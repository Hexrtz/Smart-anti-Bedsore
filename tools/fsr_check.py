#!/usr/bin/env python3
"""ตรวจสาย FSR ของ Node1 จาก Serial: แสดงค่าแต่ละจุดสด ๆ พร้อม min/max และนับครั้งที่ค่ากระโดด

Node1 พิมพ์บรรทัด "raw a b c d e f | ..." ทุก 1 s (node1/src/main.cpp)
สายหลวมจะเห็นค่ากระโดดไปมาระหว่าง ~0 กับ ~4095 ทั้งที่ไม่ได้กด

ใช้ (ใช้ python ของ PlatformIO เพราะมี pyserial อยู่แล้ว):
  ~/.platformio/penv/bin/python tools/fsr_check.py               # หาพอร์ตเอง
  ~/.platformio/penv/bin/python tools/fsr_check.py /dev/cu.usbmodem1101
ขั้นตอน: ปล่อยไว้เฉย ๆ ~20 s (ไม่กด) แล้วกดทีละจุด ขยับสายเบา ๆ ดูว่า "กระโดด" เพิ่มไหม  Ctrl+C เพื่อจบ
ต้องปิด Serial Monitor ตัวอื่นก่อน (พอร์ตเปิดได้ทีละโปรแกรม)
"""
import glob
import sys
import time

import serial

ORDER = ["shoulder_l", "shoulder_r", "hip_l", "hip_r", "heel_l", "heel_r"]
GPIO = [4, 5, 6, 7, 8, 9]
JUMP = 2000          # ค่าเปลี่ยนเกินนี้ภายใน 1 s = นับเป็น "กระโดด"


def find_port():
    ports = sorted(glob.glob("/dev/cu.usbmodem*") + glob.glob("/dev/cu.usbserial*") + glob.glob("/dev/ttyACM*"))
    if not ports:
        sys.exit("ไม่เจอพอร์ต Node1: เสียบสาย USB (ช่อง USB ไม่ใช่ COM) แล้วลองใหม่")
    return ports[0]


def main():
    port = sys.argv[1] if len(sys.argv) > 1 else find_port()
    ser = serial.Serial(port, 115200, timeout=2)
    print(f"อ่านจาก {port}  (Ctrl+C เพื่อจบ)\n")
    lo, hi, jumps, last = [4095] * 6, [0] * 6, [0] * 6, None
    n = 0
    t0 = time.time()
    try:
        while True:
            line = ser.readline().decode(errors="replace").strip()
            if not line.startswith("raw "):
                if line:
                    print(f"   [{line}]")
                continue
            try:
                vals = [int(x) for x in line[4:].split("|")[0].split()][:6]
            except ValueError:
                continue
            if len(vals) != 6:
                continue
            n += 1
            for i, v in enumerate(vals):
                lo[i], hi[i] = min(lo[i], v), max(hi[i], v)
                if last and abs(v - last[i]) >= JUMP:
                    jumps[i] += 1
            last = vals
            out = [f"\033[H\033[J[{n} แถว, {time.time() - t0:.0f} s]  กดทีละจุด/ขยับสายเบา ๆ แล้วดูคอลัมน์ 'กระโดด'\n",
                   f"{'จุด':<12}{'GPIO':>5}{'ตอนนี้':>8}{'min':>7}{'max':>7}{'กระโดด':>8}"]
            for i, name in enumerate(ORDER):
                flag = "  <-- สายน่าจะหลวม" if jumps[i] >= 3 else ""
                out.append(f"{name:<12}{GPIO[i]:>5}{vals[i]:>8}{lo[i]:>7}{hi[i]:>7}{jumps[i]:>8}{flag}")
            print("\n".join(out), flush=True)
    except KeyboardInterrupt:
        pass
    finally:
        ser.close()
    print("\nสรุป:")
    for i, name in enumerate(ORDER):
        verdict = "สงสัยสายหลวม" if jumps[i] >= 3 else ("ไม่เคยถูกกด (ตรวจว่ากดแล้วหรือยัง)" if hi[i] < 300 else "ปกติ")
        print(f"  {name:<12} GPIO{GPIO[i]}: min {lo[i]:>4} max {hi[i]:>4} กระโดด {jumps[i]:>3} -> {verdict}")


if __name__ == "__main__":
    main()
