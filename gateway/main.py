"""Gateway main: รวมทุกส่วนของ Gateway เป็นโปรแกรมเดียว

  receiver.py      รับ UDP จาก Node, ตรวจ Schema, ACK, กันซ้ำ      (G1, E4)
  rules.py         ตรรกะ Closed-loop สร้าง event และสั่งมอเตอร์      (G4)
  motor.py         ยก/ลดพนักพิง พร้อม Limit Switch และ Timeout       (G3, M7)
  env_sensors.py   DHT22 + MQ-135 ของ Gateway                        (G2)
  cloud.py         เขียน Firebase ผ่าน store_forward.py              (G6, G5, E4, E5)

รัน:
  python gateway/main.py                    ใช้งานจริงบน Pi
  python gateway/main.py --dry-run          ไม่เขียน Firebase พิมพ์ออกจอแทน
  python gateway/main.py --dry-run --no-hw  ทดสอบบนโน้ตบุ๊ก (จำลองมอเตอร์ ไม่อ่านเซนเซอร์)
  python gateway/main.py --no-home          ไม่ลดพนักพิงลงราบตอนเริ่มโปรแกรม
"""
import argparse
import asyncio
import logging
import time

import receiver
from cloud import Cloud
from env_sensors import EnvSensors
from motor import Motor
from rules import Rules
from settings import CONFIG, RATES

KNOWN_NODES = [k for k in CONFIG["pins"] if k.startswith("node")]   # node1, node2 จาก config.yaml
LISTENER_CHECK_S = 5   # เช็กทุกกี่วินาทีว่าตัวรับคำสั่งจาก Dashboard ยังทำงาน
MLX_OFFSET_C = CONFIG["temperature"]["mlx_offset_c"]


def calibrate_body(data: dict):
    """บวกค่าชดเชย MLX90614 ให้ body_c ก่อนส่งต่อ (Dashboard, history, เกณฑ์ไข้ใช้ค่าเดียวกัน)

    MLX90614 วัดผิวหน้าผาก ซึ่งต่ำกว่าปรอทวัดไข้เฉลี่ย 2.04 °C (วัดเทียบ MT1981 10 ครั้ง 6 ธ.ค.)
    เก็บค่าดิบไว้ใน body_raw_c ด้วย history จึงยังมีข้อมูลดิบจากเซนเซอร์ (M5)
    body_c เป็น null (เซนเซอร์เสีย) ปล่อยไว้เป็น null
    """
    raw = data.get("body_c")
    if raw is None or not MLX_OFFSET_C:
        return
    data["body_raw_c"] = raw
    data["body_c"] = round(raw + MLX_OFFSET_C, 1)


async def run(args):
    loop = asyncio.get_running_loop()
    cloud = Cloud(dry_run=args.dry_run)
    motor = Motor(on_state=cloud.backrest, hardware=not args.no_hw)
    rules = Rules(cloud, motor)
    env = EnvSensors(enabled=not args.no_hw)

    async def on_message(msg: dict, recv_ms: int):
        logging.debug("%s seq=%-5d %s", msg["node"], msg["seq"], msg["type"])
        if msg["type"] == "temp":
            calibrate_body(msg["data"])
        if msg["type"] == "fsr":
            cloud.on_fsr(msg, recv_ms)          # fsr มีการลดความถี่ history ในตัว
        else:
            cloud.history(msg["node"], msg["type"], msg["data"], recv_ms)
        await rules.on_message(msg, recv_ms)

    async def on_online(node: str, recv_ms: int):
        logging.info("%s online", node)
        cloud.node_status(node, True, recv_ms)

    async def on_offline(node: str, last_seen_ms: int):
        cloud.node_status(node, False, last_seen_ms)
        rules.event("node_offline", "warn", {"node": node}, dedup=False)

    async def env_loop():
        while True:
            values = await asyncio.to_thread(env.read)
            if values:
                cloud.vitals({k: values[k] for k in ("room_c", "humidity", "aq")})
                cloud.history("gateway", "env", values, int(time.time() * 1000))
                rules.on_env(values)
            await asyncio.sleep(RATES["env_every_s"])

    # ล้างสถานะ online ที่ค้างจากรอบก่อน: Gateway เพิ่งเริ่ม ยังไม่ได้ยินใครเลย
    # Node ไหนส่งข้อความมาจะถูกตั้งเป็น online อีกครั้งใน on_online (outbox ส่งตามลำดับ ค่า false ไปก่อนเสมอ)
    for node in KNOWN_NODES:
        cloud.update(f"live/nodes/{node}", {"online": False})

    # คำสั่งจาก Dashboard มาจาก thread ของ firebase-admin ต้องส่งเข้า event loop
    def open_listener():
        return cloud.listen_commands(
            lambda cmd: asyncio.run_coroutine_threadsafe(rules.on_command(cmd), loop))
    listener = open_listener()

    async def watch_listener():
        """เปิดตัวรับคำสั่งใหม่ถ้ามันตาย

        firebase-admin ต่อ stream ใหม่เองตอนเน็ตสะดุด แต่ถ้าต่อไม่สำเร็จ (DNS ล้มตอน Hotspot หลุด)
        thread ของมันจะ crash แล้วหยุดเงียบ ๆ ปุ่มบน Dashboard จะไม่มีผลอีกเลยจน restart
        (เจอ 5 ธ.ค. 18:10 แบบเดียวกับที่ notifier เจอใน F1)
        """
        nonlocal listener
        while True:
            await asyncio.sleep(LISTENER_CHECK_S)
            thread = getattr(listener, "_thread", None)   # ListenerRegistration._thread ของ firebase-admin
            if listener is None or thread is None or thread.is_alive():
                continue
            logging.warning("command listener stopped (network lost), reopening")
            try:
                listener = await asyncio.to_thread(open_listener)
                logging.info("command listener back")
            except Exception as e:  # noqa: BLE001  เน็ตยังไม่กลับ: ลองใหม่รอบหน้า
                logging.warning("cannot reopen command listener: %s (retry in %d s)", e, LISTENER_CHECK_S)

    async def home():
        await rules.backrest("down", "startup")
        # เขียนสถานะจริงทับค่าที่ค้างใน Firebase จากรอบก่อน (เช่น fault)
        # เพราะ motor แจ้งเฉพาะตอนสถานะเปลี่ยน ถ้าราบอยู่แล้วจะไม่มีการเขียน
        cloud.backrest(motor.state)

    if not args.no_home:
        logging.info("homing: lowering backrest to flat")
        asyncio.ensure_future(home())

    transport, proto = await receiver.start(on_message, on_offline, on_online)
    try:
        await asyncio.gather(cloud.outbox.worker(), proto.watch_offline(), env_loop(), watch_listener())
    finally:
        motor.stop()
        transport.close()
        if listener:
            listener.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="ไม่เขียน Firebase พิมพ์ออกจอแทน")
    ap.add_argument("--no-hw", action="store_true", help="ไม่ใช้ GPIO/I2C (ทดสอบบนโน้ตบุ๊ก)")
    ap.add_argument("--no-home", action="store_true", help="ไม่ลดพนักพิงตอนเริ่ม")
    ap.add_argument("-v", "--verbose", action="store_true", help="แสดงทุกข้อความที่รับ")
    args = ap.parse_args()
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO,
                        format="%(asctime)s %(name)-8s %(levelname)-7s %(message)s", datefmt="%H:%M:%S")
    for noisy in ("urllib3", "google", "cachecontrol"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    try:
        asyncio.run(run(args))
    except KeyboardInterrupt:
        logging.info("stopped")


if __name__ == "__main__":
    main()
