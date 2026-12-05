"""ทดสอบพนักพิงเตียงหลังซ่อม (รันบน Pi ในโฟลเดอร์ gateway/ หลัง source .venv/bin/activate)

ต้องหยุด Gateway ก่อน เพราะใช้ GPIO ชุดเดียวกัน:  sudo systemctl stop smartbed-gateway

  python bedtest.py limits            ดูสถานะ limit switch สด ๆ 20 วินาที (เอามือกดทีละตัว มอเตอร์ไม่หมุน)
  python bedtest.py jog up 0.3        หมุนสั้น ๆ 0.3 วินาที ดูว่าทิศถูกและข้อต่อแกนไม่ลื่น (สูงสุด 10 s)
  python bedtest.py jog down 0.3
  python bedtest.py cycle 3           ยกขึ้น-ลดลงครบรอบ 3 รอบด้วย Motor.go() ตัวเดียวกับ Gateway
                                      สรุปเวลา เฉลี่ย/ต่ำสุด/สูงสุด และแรงดัน current sense (ADS1115 A1)
เพิ่ม --no-hw เพื่อลองบนเครื่องที่ไม่มี GPIO (มอเตอร์จำลอง)

ดูผล cycle:
  - เวลายกปกติ ~1.2 s ลด ~1.9 s (วัด 14 พ.ย. ที่ PWM 50%) ถ้านานขึ้นมากหรือแต่ละรอบต่างกันเยอะ = ข้อต่อลื่นหรือฝืด
  - "fault" จาก timeout (เกิน timeout_s) = มอเตอร์หมุนแต่พนักพิงไม่ถึง limit (ข้อต่อหลุด/ลื่น) หรือ limit ไม่ทำงาน
  - CS ต่ำผิดปกติขณะหมุน = มอเตอร์หมุนตัวเปล่า (แกนไม่จับ), สูงผิดปกติ = ติดขัด
"""
import argparse
import statistics
import subprocess
import sys
import threading
import time

from motor import M, PINS, UP_DIR, Motor

MAX_JOG_S = 10.0   # เพดานสำหรับทดสอบ (นานกว่า timeout 5 s ของ Gateway ใช้ตอนหาสาเหตุเท่านั้น ยังหยุดเมื่อชน limit)


def gateway_running() -> bool:
    try:
        r = subprocess.run(["systemctl", "is-active", "smartbed-gateway"], capture_output=True, text=True)
        return r.stdout.strip() == "active"
    except FileNotFoundError:          # ไม่ใช่ Linux/systemd
        return False


class CurrentSampler:
    """อ่านแรงดันขา current sense ของบอร์ดมอเตอร์ (ADS1115 ช่อง motor_cs_channel) ระหว่างหมุน"""

    def __init__(self, enabled: bool):
        self.ads = None
        if enabled:
            try:
                from env_sensors import MQ135   # ใช้ฟังก์ชันอ่าน ADS1115 ตัวเดียวกับ Gateway
                ads = MQ135()
                if ads.bus:
                    ads.read_volts(PINS["motor_cs_channel"])
                    self.ads = ads
            except Exception as e:  # noqa: BLE001
                print(f"(อ่าน current sense ไม่ได้: {e} ข้ามส่วนนี้)")
        self.samples, self._run = [], False

    def __enter__(self):
        self.samples, self._run = [], True
        if self.ads:
            self.t = threading.Thread(target=self._loop, daemon=True)
            self.t.start()
        return self

    def _loop(self):
        while self._run:
            try:
                self.samples.append(self.ads.read_volts(PINS["motor_cs_channel"]))
            except OSError:
                pass

    def __exit__(self, *exc):
        self._run = False
        if self.ads:
            self.t.join(timeout=1)

    def text(self):
        if not self.samples:
            return ""
        return f"  CS เฉลี่ย {statistics.mean(self.samples):.3f} V สูงสุด {max(self.samples):.3f} V ({len(self.samples)} ค่า)"


def show_limits(m: Motor, seconds: float):
    print(f"limit_lower = GPIO{PINS['limit_lower']} (กดตอนเตียงราบ), limit_upper = GPIO{PINS['limit_upper']} (กดตอน 45°)")
    print("เอามือกดทีละตัว ค่าต้องเปลี่ยนเป็น 'กด' เฉพาะตัวที่กด ถ้าขึ้น 'กด' ทั้งที่ไม่ได้กด = สายหลุด (NC)\n")
    end = time.monotonic() + seconds
    last = None
    while time.monotonic() < end:
        cur = (m._hit_lower(), m._hit_upper())
        if cur != last:
            lo, up = ("กด" if x else "ปล่อย" for x in cur)
            print(f"{time.strftime('%H:%M:%S')}  ล่าง: {lo:5}  บน: {up:5}" + ("   <- กดทั้งคู่ = ผิดปกติ" if all(cur) else ""))
            last = cur
        time.sleep(0.05)


def jog(m: Motor, direction: str, seconds: float):
    seconds = min(seconds, MAX_JOG_S)
    d = 1 if direction == "up" else -1
    target = m._hit_upper if d > 0 else m._hit_lower
    if target():
        print(f"ชน limit ฝั่ง {direction} อยู่แล้ว ไม่หมุน")
        return
    print(f"หมุน {direction} {seconds:.2f} s ที่ PWM {M['pwm_duty']:.0%} (MOTOR_UP_DIR={UP_DIR})")
    t0 = last = time.monotonic()
    try:
        m._drive(d, M["pwm_duty"])
        while (el := time.monotonic() - t0) < seconds:
            if m.fake:
                now = time.monotonic(); m.fake.tick(now - last); last = now
            if target():
                print(f"ชน limit หลัง {el:.2f} s หยุด")
                break
            time.sleep(0.005)
    finally:
        m.stop()
    print("ถ้าพนักพิงขยับผิดทิศ ให้กลับเครื่องหมาย MOTOR_UP_DIR ใน .env (ห้ามสลับสาย)")


def cycle(m: Motor, n: int, cs: CurrentSampler):
    times = {"up": [], "down": []}
    if not m._hit_lower():
        print("ยังไม่ราบ ลดลงก่อน...")
        ok, why = m.go("down")
        if not ok:
            print(f"ลดลงไม่สำเร็จ: {why}  หยุดทดสอบ")
            return 1
    for i in range(1, n + 1):
        for action in ("up", "down"):
            with cs:
                t0 = time.monotonic()
                ok, why = m.go(action)
                el = time.monotonic() - t0 - M["reverse_pause_s"]
            print(f"รอบ {i} {action:4}: {'ผ่าน' if ok else 'ไม่ผ่าน ' + why}  {el:.2f} s{cs.text()}")
            if not ok:
                print("\nเข้าสถานะ fault: มอเตอร์ไม่ถึง limit ภายใน timeout หรือ limit ทั้งสองตัวทำงานพร้อมกัน")
                print("ตรวจข้อต่อแกนมอเตอร์กับบานพับ และรัน 'python bedtest.py limits'")
                m.stop()
                return 1
            times[action].append(el)
            time.sleep(1)
    print(f"\nสรุป {n} รอบ (PWM {M['pwm_duty']:.0%}, timeout {M['timeout_s']} s)")
    for action, ts in times.items():
        print(f"  {action:4}: เฉลี่ย {statistics.mean(ts):.2f} s  ต่ำสุด {min(ts):.2f}  สูงสุด {max(ts):.2f}")
    return 0


def main():
    ap = argparse.ArgumentParser(description="ทดสอบพนักพิงเตียง")
    ap.add_argument("--no-hw", action="store_true", help="ใช้มอเตอร์จำลอง ไม่แตะ GPIO")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("limits"); p.add_argument("seconds", nargs="?", type=float, default=20)
    p = sub.add_parser("jog"); p.add_argument("direction", choices=["up", "down"]); p.add_argument("seconds", nargs="?", type=float, default=0.3)
    p = sub.add_parser("cycle"); p.add_argument("n", nargs="?", type=int, default=3)
    a = ap.parse_args()

    if not a.no_hw and gateway_running():
        sys.exit("Gateway ยังรันอยู่ (ใช้ GPIO ชุดเดียวกัน) หยุดก่อน: sudo systemctl stop smartbed-gateway")

    m = Motor(on_state=lambda s: None, hardware=not a.no_hw)
    try:
        if a.cmd == "limits":
            show_limits(m, a.seconds)
        elif a.cmd == "jog":
            jog(m, a.direction, a.seconds)
        else:
            return cycle(m, a.n, CurrentSampler(enabled=not a.no_hw))
    except KeyboardInterrupt:
        print("\nหยุด (Ctrl+C)")
    finally:
        m.stop()
    return 0


if __name__ == "__main__":
    sys.exit(main())
