# dashboard/

**เจ้าของ:** Nantapong Srihattaphadungkit
**งานทั้งหมด:** https://claude.ai/artifact/97auhoAfpfSnvjgzeFN7gk

Web Dashboard (Firebase JS SDK + Firebase Hosting) อ่านโครงสร้างข้อมูลจาก Contract ข้อ 4

## ไฟล์

| ไฟล์ | หน้าที่ |
| --- | --- |
| `index.html` | โครงหน้า Login + Dashboard |
| `style.css` | หน้าตา (ออกแบบให้พอดีจอ laptop 1366×768 ขึ้นไป) |
| `render.js` | ค่า threshold (คัดลอกจาก `shared/config.yaml`) และโค้ดวาดข้อมูลทั้งหมด |
| `app.js` | Firebase Auth + `onValue()` ของ `beds/bed01/...` แล้วส่งให้ `render.js` |
| `firebase-config.js` | ค่า `firebaseConfig` ของเว็บ (ใส่เองจาก Firebase console) |

## รันในเครื่อง

```bash
cd dashboard && python3 -m http.server 8000
```

เปิด http://localhost:8000 (ต้องเปิดผ่าน http server เพราะใช้ ES modules เปิดไฟล์ตรงๆ ไม่ได้)

## Firebase Rules

Rules ของ Realtime Database เก็บไว้ที่ [`database.rules.json`](../database.rules.json) (root ของ repo) และ `firebase.json` ชี้ไปที่ไฟล์นี้แล้ว
**ไฟล์นี้คือตัวจริง** แก้ Rules ให้แก้ไฟล์นี้ แล้ว deploy ห้ามแก้ใน Console อย่างเดียว ไม่งั้น deploy ครั้งหน้าจะทับของใน Console

### หลักที่ต้องรู้ก่อน

- ค่าเริ่มต้นคือ **ห้ามทุกอย่าง** path ไหนไม่มี rule อนุญาต = อ่าน/เขียนไม่ได้
- Rules **ไหลลงลูก (cascade) แบบให้สิทธิ์เพิ่มได้อย่างเดียว** ถ้า parent อนุญาตแล้ว ลูกเขียน `false` ก็เอาคืนไม่ได้
  ส่วน `false` ที่ parent ก็ไม่ได้ห้ามลูก ลูกยังให้สิทธิ์ของตัวเองได้ (ใช้กับ `ack` ข้างล่าง)
- `auth` = ผู้ใช้ที่ล็อกอินผ่าน Firebase Auth (Dashboard ใช้ Email/Password) `data` = ค่าเดิมใน path นั้นก่อนเขียน

### อธิบายทีละบรรทัด

| Rule | ป้องกันอะไร |
| --- | --- |
| `"beds": { "$bed": { ... } }` | `$bed` คือตัวแปรแทนชื่อเตียง (`bed01`) rule ข้างในใช้กับทุกเตียง ที่ root และ `beds` เองไม่มี `.read` จึงไม่มีใครอ่านทั้งฐานหรือ list รายชื่อเตียงได้ |
| `".read": "auth != null"` | อ่านข้อมูลเตียงได้เฉพาะคนที่ล็อกอินแล้ว คนที่ได้ URL ของฐานข้อมูลไปแต่ไม่มีบัญชีอ่านข้อมูลผู้ป่วยไม่ได้ (การซ่อนหน้า Dashboard อย่างเดียวไม่พอ เพราะเรียก REST API ตรงได้) สิทธิ์อ่านไหลลงทุก path ข้างใต้ |
| `"live": { ".write": false }` | ค่าสดของเซนเซอร์และสถานะพนักพิง มีแค่ Gateway ที่เขียน กันไม่ให้ใครแก้ค่าแรงกด อุณหภูมิ หรือสถานะ node จากหน้าเว็บ (ค่าปลอมอาจทำให้พยาบาลเข้าใจผิด) |
| `"history": { ".write": false, ... }` | ข้อมูลดิบย้อนหลัง (M5) ห้ามแก้หรือลบจาก client ข้อมูลที่ใช้วิเคราะห์จึงเชื่อถือได้ |
| `"$day": { ".indexOn": ["ts"] }` | ไม่ใช่สิทธิ์ แต่ให้ server สร้าง index ตาม `ts` ในแต่ละวัน `history.js` ใช้ `orderByChild("ts").startAt(...)` ถ้าไม่มี index SDK จะโหลดทั้งวันมากรองในเครื่องและขึ้น warning |
| `"events": { ".indexOn": ["ts"] }` | index ให้ query `orderByChild("ts").limitToLast(...)` ใน `app.js` ดึงแค่ event ล่าสุดได้เร็ว |
| `"$id": { ".write": false }` | ห้ามสร้าง แก้ หรือลบ event จาก client event มาจาก Gateway เท่านั้น กันการลบเหตุวิกฤตทิ้งหรือแก้ severity |
| `"ack": { ".write": "auth != null && !data.exists()" }` | ยกเว้นช่อง `ack` ของแต่ละ event: คนที่ล็อกอินแล้วกด "รับทราบ" ได้ แต่ **เขียนได้ครั้งเดียว** (`!data.exists()` = ยังไม่มี ack) คนที่สองเขียนทับชื่อคนแรกไม่ได้ และลบ ack ทิ้งก็ไม่ได้ (การลบคือการเขียน `null` ซึ่งต้องผ่านเงื่อนไขเดียวกัน) Dashboard ใช้ `runTransaction` ด้วย จึงรู้ว่าใครกดก่อนและแสดงชื่อคนนั้น |
| `"commands": { ".write": "auth != null" }` | คนที่ล็อกอินแล้วสั่งพนักพิง (`commands/backrest`) ได้ คนนอกสั่งเตียงไม่ได้ Gateway เป็นคนตัดสินว่าทำได้ไหม (limit, busy, fault) แล้วตอบ `status` เอง |

### ทำไม Gateway และ Notifier เขียน `live`, `history`, `events` ได้ทั้งที่ `.write: false`

Gateway (`gateway/cloud.py`) และ Notifier (`notifier/notifier.py`) ใช้ **Firebase Admin SDK** กับ Service Account (`/etc/smartbed/sa.json`)
Admin SDK ขอ token ด้วยกุญแจของ Service Account ซึ่งมีสิทธิ์ผู้ดูแลระบบของโปรเจค server จึง **ข้าม Security Rules ทั้งหมด**
Rules มีผลกับ client SDK เท่านั้น (Dashboard ในเบราว์เซอร์ ที่ทุกคนเปิด DevTools แก้โค้ดได้) ผลที่ตามมา:

- ไฟล์ Service Account ต้องเก็บเป็นความลับ (chmod 600 บน Pi เท่านั้น ห้าม commit ห้ามส่งในแชท) ใครได้ไฟล์ไป = เขียนได้ทุกอย่าง
- กฎ "ack เขียนได้ครั้งเดียว" ไม่บังคับกับ Notifier ได้ Notifier จึงกันเขียนทับเองในโค้ดด้วย transaction (`FirebaseStore.ack`)

### ข้อจำกัดที่รู้อยู่ (ยังไม่ได้แก้)

- ไม่มี `.validate` client ที่ล็อกอินแล้วเขียนค่ารูปแบบอะไรก็ได้ลง `ack` และ `commands` (Gateway ตอบ `rejected` ถ้า action ไม่รู้จัก) และเขียน `events/<id ที่ไม่มีอยู่>/ack` ได้
- ทุกบัญชีที่ล็อกอินได้มีสิทธิ์เท่ากัน จึงควรปิดการสมัครเอง (สร้างบัญชีให้พยาบาลจาก Console เท่านั้น)

### Deploy

ติดตั้ง Firebase CLI ครั้งแรก (ต้องมี Node.js):

```bash
npm install -g firebase-tools
```

```bash
firebase login
```

จาก root ของ repo (`.firebaserc` ตั้งโปรเจค `smart-antibedsore` ไว้แล้ว) deploy เฉพาะ Rules ไม่แตะ Hosting:

```bash
firebase deploy --only database
```

หลัง deploy ดูใน Console → Realtime Database → Rules ว่าตรงกับไฟล์ ถ้าอยากลองก่อน ใช้ Rules Playground ใน Console (เช่น ลองเขียน `events/<id>/ack` ซ้ำ ต้องขึ้น denied)
