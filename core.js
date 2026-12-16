/**
 * โมดูลกติกากลาง: ค่าคงที่ สถานะ โรล และ error code ของระบบ
 * เป็นฟังก์ชันล้วน ไม่แตะ Google หรือ LINE
 * ไฟล์เดียวกันนี้ใช้ทั้งใน Apps Script, หน้าจอ LIFF และชุดทดสอบ (Node)
 */
var Core = (function () {
  // โรลของผู้ใช้ (ดู GLOSSARY.md)
  // ใบงาน 27: SAFETY = จป · DEPT_HEAD = หัวหน้าแผนก · DIRECTOR = ผอ.
  var ROLES = ['STAFF', 'LEAD', 'PLANNER', 'TECH', 'ADMIN', 'SAFETY', 'DEPT_HEAD', 'DIRECTOR'];

  // สถานะของผู้ใช้ในชีต Users
  var USER_STATUS = {
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    DISABLED: 'DISABLED',
  };

  // สถานะที่ "ดูข้อมูลตัวเอง" ตอบกลับ: เพิ่มกรณียังไม่ลงทะเบียนจากสถานะในชีต
  var ME_STATUS = {
    NOT_REGISTERED: 'NOT_REGISTERED',
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    DISABLED: 'DISABLED',
  };

  // error code ที่คงที่ ห้ามเปลี่ยนชื่อ เพราะหน้าจอและ backend ใหม่ตอนย้ายเข้าบริษัทต้องใช้ชื่อเดียวกัน
  var ERROR = {
    BAD_REQUEST: 'BAD_REQUEST',
    UNAUTHENTICATED: 'UNAUTHENTICATED',
    UNKNOWN_ACTION: 'UNKNOWN_ACTION',
    NOT_REGISTERED: 'NOT_REGISTERED',
    PENDING_APPROVAL: 'PENDING_APPROVAL',
    REJECTED: 'REJECTED',
    DISABLED: 'DISABLED',
    FORBIDDEN: 'FORBIDDEN',
    VALIDATION: 'VALIDATION',
    NOT_FOUND: 'NOT_FOUND',
    ALREADY_REGISTERED: 'ALREADY_REGISTERED',
    INTERNAL: 'INTERNAL',
    // sap-helper 12: คำขอจากโปรแกรมบนคอม
    PC_KEY_INVALID: 'PC_KEY_INVALID',
    PC_DISABLED: 'PC_DISABLED',
    PAIR_CODE_EXPIRED: 'PAIR_CODE_EXPIRED',
    PAIR_CODE_USED: 'PAIR_CODE_USED',
    // sap-helper 13: User SAP นี้มีเจ้าของแล้ว
    SAP_USER_TAKEN: 'SAP_USER_TAKEN',
    // sap-helper 14: สวิตช์ SAP_HELPER_ON ปิดโปรแกรมทั้งระบบ
    HELPER_OFF: 'HELPER_OFF',
    // sap-helper 15: รุ่นต่ำกว่ารุ่นต่ำสุดเขียนอะไรไม่ได้ · มีคนกำลังเปิดงานนี้อยู่ · อาจเปิดไปแล้ว (ต้องยืนยันว่าตรวจใน SAP แล้ว)
    HELPER_OLD: 'HELPER_OLD',
    SAP_LOCKED: 'SAP_LOCKED',
    SAP_MAYBE_OPENED: 'SAP_MAYBE_OPENED',
  };

  // ข้อความภาษาไทยของแต่ละ error ที่หน้าจอแสดงได้เลย
  var ERROR_MESSAGE = {
    BAD_REQUEST: 'คำขอไม่ถูกต้อง',
    UNAUTHENTICATED: 'ยืนยันตัวตนกับ LINE ไม่สำเร็จ กรุณาเปิดแอปจากแชทใหม่อีกครั้ง',
    UNKNOWN_ACTION: 'ไม่รู้จักคำสั่งนี้',
    NOT_REGISTERED: 'กรุณาลงทะเบียนก่อนใช้งาน',
    PENDING_APPROVAL: 'คำขอใช้งานของคุณรอแอดมินอนุมัติ',
    REJECTED: 'คำขอไม่ผ่าน ติดต่อแอดมิน',
    DISABLED: 'บัญชีของคุณถูกระงับ ติดต่อแอดมิน',
    FORBIDDEN: 'คุณไม่มีสิทธิ์ทำรายการนี้',
    VALIDATION: 'ข้อมูลไม่ถูกต้อง',
    NOT_FOUND: 'ไม่พบข้อมูล',
    ALREADY_REGISTERED: 'คุณลงทะเบียนไว้แล้ว',
    INTERNAL: 'ระบบขัดข้อง กรุณาลองใหม่',
    PC_KEY_INVALID: 'กุญแจคอมใช้ไม่ได้ ให้แอดมินผูกคอมนี้ใหม่',
    PC_DISABLED: 'คอมนี้ถูกปิดใช้ ให้แอดมินผูกคอมนี้ใหม่',
    PAIR_CODE_EXPIRED: 'QR นี้หมดอายุแล้ว ให้กด "ขอ QR ใหม่" ที่หน้าต่างโปรแกรมบนคอม แล้วสแกนใหม่',
    PAIR_CODE_USED: 'QR นี้ถูกใช้ผูกคอมไปแล้ว ถ้าคอมยังไม่ได้ผูก ให้กด "ขอ QR ใหม่" ที่หน้าต่างโปรแกรม',
    SAP_USER_TAKEN: 'User SAP นี้ผูกกับคนอื่นแล้ว ถ้าผูกผิดคน ให้แอดมินยกเลิกการผูกในหน้าคอมที่ผูกก่อน',
    HELPER_OFF: 'ปิดโปรแกรมช่วยเปิด Noti ไว้ชั่วคราว ให้ทำใน SAP แบบเดิมไปก่อน (แอดมินเปิดได้ที่ Config SAP_HELPER_ON)',
    HELPER_OLD: 'โปรแกรมรุ่นนี้เก่าเกินไป ให้อัปเดตก่อน',
    SAP_LOCKED: 'มีคนกำลังเปิดงานนี้อยู่',
    SAP_MAYBE_OPENED: 'อาจเปิดไปแล้ว ตรวจใน SAP ก่อน',
  };

  // แปลงสถานะผู้ใช้ที่ยังไม่อนุมัติเป็น error code ที่ใช้ปฏิเสธคำขอ
  function errorForUserStatus(status) {
    if (status === USER_STATUS.PENDING) return ERROR.PENDING_APPROVAL;
    if (status === USER_STATUS.REJECTED) return ERROR.REJECTED;
    if (status === USER_STATUS.DISABLED) return ERROR.DISABLED;
    return ERROR.NOT_REGISTERED;
  }

  // ตรวจว่าเป็นโรลที่ระบบรู้จัก
  function isRole(value) {
    return ROLES.indexOf(value) !== -1;
  }

  // โรลที่ขอได้เองตอนลงทะเบียน แอดมินกำหนดได้อย่างเดียว ขอเองไม่ได้
  var REQUESTABLE_ROLES = ['STAFF', 'LEAD', 'PLANNER', 'TECH', 'SAFETY', 'DEPT_HEAD', 'DIRECTOR'];

  var NAME_MAX = 100;
  var DEPARTMENT_MAX = 50;
  var EMAIL_MAX = 100;
  // ค่าในคอลัมน์ Email ของชีต Users เมื่อผู้ใช้ติ๊ก "ไม่มีอีเมล" (ว่าง = ยังไม่เคยถาม)
  var NO_EMAIL = 'ไม่มี';
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // อีเมลที่ใช้ได้จริงจากชีต Users ("ไม่มี" ว่าง หรือผิดรูปแบบคืน '')
  function usableEmail(value) {
    var email = text(value);
    return email.length <= EMAIL_MAX && EMAIL_PATTERN.test(email) ? email : '';
  }

  // sap-helper 04: โรลที่ต้องมีอีเมล (หัวหน้ากะ จป) · อีเมลของคนเปิด Noti ใช้แทนเมื่อผู้แจ้งไม่มีอีเมล
  var EMAIL_REQUIRED_ROLES = ['LEAD', 'SAFETY'];
  function emailRequired(role) {
    return EMAIL_REQUIRED_ROLES.indexOf(role) !== -1;
  }

  // คำเตือนแอดมินเมื่ออนุมัติหรือเปลี่ยนโรลเป็นหัวหน้ากะ/จป ให้คนที่ยังไม่มีอีเมล (names = ชื่อคนเหล่านั้น) · ไม่มีคืน ''
  function missingEmailWarning(names) {
    if (!names || !names.length) return '';
    return names.join(', ') + ' ยังไม่มีอีเมล · ใช้ระบบได้ตามปกติ แต่โปรแกรมเปิด Noti จะเว้นช่อง Requester E-mail ให้กรอกเองเมื่อผู้แจ้งก็ไม่มีอีเมล'
      + ' · ใส่อีเมลได้ที่ชีต Users คอลัมน์ Email';
  }

  // แปลงเวลาเป็นข้อความเวลาไทย เช่น 2026-10-28 08:00:00 (ไทยไม่มีเวลาออมแสง จึงบวก 7 ชั่วโมงได้ตรง ๆ)
  function formatTime(date) {
    var shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
    return shifted.toISOString().slice(0, 19).replace('T', ' ');
  }

  // ตัดช่องว่างและขีดออกจากเบอร์โทร เช่น 081-234 5678 → 0812345678
  function normalizePhone(value) {
    return String(value == null ? '' : value).replace(/[\s-]/g, '');
  }

  // เบอร์สำหรับโทรและแสดงผล: เบอร์ที่พิมพ์ลงชีตเองเป็นตัวเลข ชีตตัดเลข 0 ข้างหน้าทิ้ง (0879649498 → 879649498)
  // เบอร์มือถือไทยมี 10 หลักขึ้นต้นด้วย 0 จึงเติม 0 คืนให้เมื่อเหลือ 9 หลัก
  function phoneForCall(value) {
    var digits = normalizePhone(value).replace(/\D/g, '');
    return /^[1-9]\d{8}$/.test(digits) ? '0' + digits : digits;
  }

  // ตรวจข้อมูลลงทะเบียน คืน { ok, fields } โดย fields บอกข้อความผิดของแต่ละช่อง
  // departments คือรายชื่อแผนกที่เปิดใช้ (จากชีต Departments) ถ้าส่งมา แผนกต้องอยู่ในรายการนี้
  function validateRegistration(input, departments) {
    input = input || {};
    var fields = {};
    var realName = String(input.realName == null ? '' : input.realName).trim();
    var department = String(input.department == null ? '' : input.department).trim();
    var phone = normalizePhone(input.phone);

    if (!realName) fields.realName = 'กรุณากรอกชื่อ-นามสกุลจริง';
    else if (realName.length > NAME_MAX) fields.realName = 'ชื่อยาวเกิน ' + NAME_MAX + ' ตัวอักษร';

    if (!department) fields.department = 'กรุณาเลือกแผนก';
    else if (department.length > DEPARTMENT_MAX) fields.department = 'ชื่อแผนกยาวเกิน ' + DEPARTMENT_MAX + ' ตัวอักษร';
    else if (departments && departments.indexOf(department) === -1) fields.department = 'กรุณาเลือกแผนกจากรายการ';

    if (!phone) fields.phone = 'กรุณากรอกเบอร์มือถือ';
    else if (!/^0\d{9}$/.test(phone)) fields.phone = 'เบอร์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0';

    if (REQUESTABLE_ROLES.indexOf(input.requestedRole) === -1) fields.requestedRole = 'กรุณาเลือกโรลที่ขอ';

    if (input.consent !== true) fields.consent = 'กรุณาติ๊กรับทราบข้อความแจ้งเรื่องข้อมูลก่อนส่ง';

    // ใบงาน 31: อีเมลหรือติ๊ก "ไม่มีอีเมล" อย่างใดอย่างหนึ่ง · หน้าแอปรุ่นเก่าที่ไม่ส่งช่องนี้ยังลงทะเบียนได้ (อีเมลว่าง)
    // sap-helper 04: หัวหน้ากะและ จป ต้องใส่อีเมล ไม่มีตัวเลือก "ไม่มีอีเมล" (ใช้เป็น Requester E-mail สำรองใน SAP)
    var email = '';
    if (emailRequired(input.requestedRole)) {
      email = String(input.email == null ? '' : input.email).trim();
      if (!email || input.noEmail === true) fields.email = 'หัวหน้ากะและ จป ต้องใส่อีเมล';
      else if (email.length > EMAIL_MAX || !EMAIL_PATTERN.test(email)) fields.email = 'รูปแบบอีเมลไม่ถูกต้อง';
    } else if (input.noEmail === true) email = NO_EMAIL;
    else if (input.email !== undefined) {
      email = String(input.email == null ? '' : input.email).trim();
      if (!email) fields.email = 'กรุณากรอกอีเมล หรือติ๊ก "ไม่มีอีเมล"';
      else if (email.length > EMAIL_MAX || !EMAIL_PATTERN.test(email)) fields.email = 'รูปแบบอีเมลไม่ถูกต้อง';
    }

    return {
      ok: Object.keys(fields).length === 0,
      fields: fields,
      value: { realName: realName, department: department, phone: phone, requestedRole: input.requestedRole, canNoti: input.canNoti === true, email: email },
    };
  }

  // ใบงาน 28: ผู้ใช้คนนี้เปิด Notification ใน SAP เองได้ไหม (ชีต Users คอลัมน์ CanNoti: ได้ / TRUE)
  function canOpenNoti(user) {
    var v = (user || {}).CanNoti;
    return configFlagValue(v) || String(v == null ? '' : v).trim() === 'ได้';
  }

  // ---------- งาน ----------

  // สถานะงาน 5 สถานะ (SPEC หัวข้อสถานะงาน)
  var JOB_STATUS = {
    PENDING_NOTI: 'PENDING_NOTI',
    IN_REPAIR: 'IN_REPAIR',
    REPAIRED: 'REPAIRED',
    CLOSED: 'CLOSED',
    CANCELLED: 'CANCELLED',
  };

  // ชื่อสถานะภาษาไทยและชื่อสีป้าย (สีอยู่ใน liff/style.css ตาม docs/design/UI.md)
  var JOB_STATUS_LABEL = {
    PENDING_NOTI: ['รอเปิด Noti', 'warn'],
    IN_REPAIR: ['กำลังซ่อม', 'info'],
    // เจ้าของเปลี่ยนจาก "ซ่อมเสร็จ" (3 พ.ย. 2026): สถานะนี้รวมงานที่ผู้แจ้งแก้เอง และสิ่งที่ต้องทำต่อคือหัวหน้ากะปิดงาน
    REPAIRED: ['รอปิดงาน', 'ok'],
    CLOSED: ['ปิดงาน', 'ok'],
    CANCELLED: ['ยกเลิก', 'off'],
  };

  // โรลที่แจ้งงานได้ (SPEC ตารางโรลและสิทธิ์)
  var REPORTER_ROLES = ['STAFF', 'LEAD', 'ADMIN', 'SAFETY'];

  // โรลที่ทำงานหัวหน้ากะของแผนกตัวเอง: จป = หัวหน้ากะแผนกตัวเอง (SHE) + ประเมินความปลอดภัยทุกแผนก (เจ้าของตัดสิน 3 พ.ย. 2026)
  var LEAD_ROLES = ['LEAD', 'SAFETY'];

  function actsAsLead(user) {
    return LEAD_ROLES.indexOf((user || {}).Role) >= 0;
  }

  // ชื่อโรลภาษาไทย (หน้าจอแอปและโปรแกรมบนคอมใช้ชุดเดียวกัน) เรียงตามลำดับในหน้าเลือกโรล
  var ROLE_LABEL = {
    STAFF: 'พนักงานหน้างาน',
    LEAD: 'หัวหน้ากะ',
    PLANNER: 'Planner',
    TECH: 'ช่าง',
    ADMIN: 'แอดมิน',
    SAFETY: 'จป',
    DEPT_HEAD: 'หัวหน้าแผนก',
    DIRECTOR: 'ผอ.',
  };

  // sap-helper 13: โรลที่ผูก User SAP และใช้โปรแกรมช่วยเปิด Noti ได้ (สเปก sap-helper ข้อ 22)
  var SAP_USER_ROLES = ['LEAD', 'SAFETY', 'ADMIN'];

  // รหัสของปุ่ม "อื่น ๆ" ทั้งอาการและพื้นที่ ไม่มีในชีต ข้อความที่พิมพ์อยู่ใน SymptomOther / AreaOther
  var OTHER = 'OTHER';

  var TITLE_MAX = 60;
  var ASSET_MAX = 50;
  var OTHER_MAX = 30;
  var LOCATION_MAX = 100;
  var DETAIL_MAX = 500;
  var CLIENT_REQUEST_ID_MAX = 64;

  // รูป: ย่อในเครื่องก่อนส่ง ด้านยาวไม่เกิน 1600 px คุณภาพ JPEG 0.7 (SPEC กติกาหน้าจอ)
  var PHOTO_MAX_COUNT = 3;
  var PHOTO_MAX_SIDE = 1600;
  var PHOTO_QUALITY = 0.7;
  var PHOTO_PREFIX = 'data:image/jpeg;base64,';
  // รูปที่ย่อแล้วประมาณ 300 KB เป็น base64 ราว 400,000 ตัวอักษร เผื่อไว้ 5 เท่า
  var PHOTO_MAX_CHARS = 2000000;

  // ออกเลขงานถัดไปรูปแบบ R-YYMM-NNN ตามเดือนไทยของ date เลขรันเริ่มใหม่ทุกเดือน
  // existingIds คือเลขงานทั้งหมดที่มีแล้ว ต้องเรียกภายใต้ล็อกเท่านั้น กันเลขซ้ำ
  function nextJobId(existingIds, date) {
    var thai = formatTime(date);
    var prefix = 'R-' + thai.slice(2, 4) + thai.slice(5, 7) + '-';
    var max = 0;
    (existingIds || []).forEach(function (id) {
      id = String(id || '');
      if (id.indexOf(prefix) !== 0) return;
      var n = parseInt(id.slice(prefix.length), 10);
      if (n > max) max = n;
    });
    var next = String(max + 1);
    while (next.length < 3) next = '0' + next;
    return prefix + next;
  }

  // ชื่อไฟล์รูปใน Drive: {เลขงาน}_{BEFORE|AFTER}{รอบ}_{ลำดับ}.jpg รอบแรกไม่มีเลขรอบ
  function photoFileName(jobId, kind, round, index) {
    return jobId + '_' + kind + (round > 1 ? round : '') + '_' + index + '.jpg';
  }

  // ผู้แจ้งแก้งานได้ภายใน 24 ชม. นับจากแจ้ง และเฉพาะตอนรอเปิด Noti · แอดมินแก้ได้ทุกงานทุกเวลา
  // คืน { allowed, hoursLeft } โดย hoursLeft มีเฉพาะผู้แจ้ง (ปัดขึ้นเป็นชั่วโมง) ใช้แสดงบนปุ่ม "แก้ไข (เหลือ X ชม.)"
  var EDIT_WINDOW_HOURS = 24;
  function canEditJob(job, user, now) {
    if (user.Role === 'ADMIN') return { allowed: true, hoursLeft: null };
    if (job.ReporterID !== user.UserID || job.Status !== JOB_STATUS.PENDING_NOTI) return { allowed: false, hoursLeft: null };
    var start = parseTime(job.CreatedAt);
    var end = parseTime(now);
    if (start === null || end === null) return { allowed: false, hoursLeft: null };
    var left = EDIT_WINDOW_HOURS * 3600000 - (end - start);
    if (left <= 0) return { allowed: false, hoursLeft: null };
    return { allowed: true, hoursLeft: Math.ceil(left / 3600000) };
  }

  // อายุงานแบบสั้น เช่น "15 นาที" "3 ชม." "2 วัน" จากเวลาข้อความ YYYY-MM-DD HH:mm:ss สองค่า (เวลาไทยทั้งคู่)
  function ageText(from, now) {
    var a = parseTime(from);
    var b = parseTime(now);
    if (a === null || b === null) return '';
    var minutes = Math.floor((b - a) / 60000);
    if (minutes < 1) return 'ไม่ถึง 1 นาที';
    if (minutes < 60) return minutes + ' นาที';
    if (minutes < 24 * 60) return Math.floor(minutes / 60) + ' ชม.';
    return Math.floor(minutes / (24 * 60)) + ' วัน';
  }

  // ชั่วโมงหลักเดียว (เช่น 9:02:54) รับได้ด้วย เพราะชีตที่แปลงเวลาเป็นวันที่เองแสดงชั่วโมงก่อน 10 โมงโดยไม่มี 0 นำหน้า
  function parseTime(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2}):(\d{2})$/.exec(String(value || ''));
    return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
  }

  // เวลาที่อ่านจากชีตให้เป็นรูปแบบเดียว YYYY-MM-DD HH:mm:ss (เติม 0 หน้าชั่วโมงหลักเดียว)
  // ไม่งั้นเทียบเวลาแบบข้อความผิด ("… 9:02" มาทีหลัง "… 10:00") · ค่าที่ไม่ใช่เวลาคืนตามเดิม
  function normalizeTime(value) {
    if (typeof value !== 'string') return value;
    return value.replace(/^(\d{4}-\d{2}-\d{2}) (\d):(\d{2}):(\d{2})$/, '$1 0$2:$3:$4');
  }

  // ชื่อพื้นที่ของงาน: "อื่น ๆ" ใช้ชื่อที่พิมพ์ ที่เหลือแปลงรหัสเป็นชื่อ (รวมพื้นที่ที่ปิดใช้แล้ว)
  // areas คือรายการ { code, name } จากชีต Areas และตำแหน่ง SAP (ใบงาน 31 งานใหม่เก็บรหัสตำแหน่งในช่องเดียวกัน)
  function jobAreaName(job, areas) {
    if (job.AreaCode === OTHER) return job.AreaOther || '';
    var area = (areas || []).filter(function (a) { return a.code === job.AreaCode; })[0];
    return area ? area.name : job.AreaCode;
  }

  // ชื่องาน "อะไรเสีย อาการ" เช่น "ปั๊มน้ำ รั่ว" ไม่เกิน 60 ตัวอักษร
  function jobTitle(asset, symptomLabel) {
    return (asset + ' ' + symptomLabel).trim().slice(0, TITLE_MAX);
  }

  function text(value) {
    return String(value == null ? '' : value).trim();
  }

  // ตรวจข้อมูลแจ้งงาน คืน { ok, fields, value } fields บอกข้อความผิดของแต่ละช่อง
  // options.areas = [{ code, name }] และ options.symptoms = [{ code, label }] เฉพาะที่เปิดใช้
  // ชื่อช่องใน fields ตรงกับขั้นในหน้าแจ้งงาน: photos (ขั้น 1) · asset, symptom (ขั้น 2) · area, locationDetail (ขั้น 3) · detail (ขั้น 4)
  function validateJob(input, options) {
    input = input || {};
    options = options || {};
    var fields = {};
    var photos = Array.isArray(input.photos) ? input.photos : [];
    var asset = text(input.asset);
    var symptomCode = text(input.symptomCode);
    var symptomOther = text(input.symptomOther);
    var areaCode = text(input.areaCode);
    var areaOther = text(input.areaOther);
    var locationDetail = text(input.locationDetail);
    var detail = text(input.detail);

    if (!photos.length) fields.photos = 'กรุณาถ่ายรูปอาการอย่างน้อย 1 รูป';
    else if (photos.length > PHOTO_MAX_COUNT) fields.photos = 'แนบรูปได้ไม่เกิน ' + PHOTO_MAX_COUNT + ' รูป';
    else if (!photos.every(isPhoto)) fields.photos = 'รูปไม่ถูกต้อง ลองถ่ายใหม่อีกครั้ง';

    // ใบงาน 31: เลือกเครื่องจักร = ชื่อเครื่องเป็น "อะไรเสีย" · "ไม่ใช่เครื่อง" หรือไม่ได้เลือก ต้องพิมพ์เอง
    var equipmentId = text(input.equipmentId);
    var machine = null;
    if (equipmentId && equipmentId !== NOT_MACHINE) {
      machine = (options.equipment || []).filter(function (e) { return e.id === equipmentId; })[0];
      if (machine) asset = equipmentLabel(machine);
      else fields.asset = 'ไม่พบเครื่องนี้ในรายการ เลือกใหม่หรือพิมพ์เอง';
    }
    if (equipmentId && equipmentId !== NOT_MACHINE && !machine) equipmentId = '';
    else if (!asset) fields.asset = equipmentId === NOT_MACHINE ? 'กรุณาพิมพ์ว่าอะไรเสีย เช่น ประตูห้องคอนโทรล' : 'กรุณาบอกว่าอะไรเสีย';
    else if (asset.length > ASSET_MAX) fields.asset = 'ยาวเกิน ' + ASSET_MAX + ' ตัวอักษร';

    var symptom = (options.symptoms || []).filter(function (s) { return s.code === symptomCode; })[0];
    var symptomLabel = '';
    if (symptomCode === OTHER) {
      if (!symptomOther) fields.symptom = 'กรุณาพิมพ์อาการ';
      else if (symptomOther.length > OTHER_MAX) fields.symptom = 'อาการยาวเกิน ' + OTHER_MAX + ' ตัวอักษร';
      symptomLabel = symptomOther;
    } else if (!symptom) {
      fields.symptom = 'กรุณาเลือกว่าเกิดอะไรขึ้น';
    } else {
      symptomLabel = symptom.label;
      symptomOther = '';
    }

    // ใบงาน 31: ตำแหน่ง SAP ใช้ช่องเดียวกับพื้นที่ (options.locations) · พื้นที่ 6 แห่งเดิมยังรับอยู่ (หน้าแอปรุ่นเก่า)
    var area = (options.areas || []).concat(options.locations || []).filter(function (a) { return a.code === areaCode; })[0];
    var areaName = '';
    if (areaCode === OTHER) {
      if (!areaOther) fields.area = 'กรุณาพิมพ์ชื่อพื้นที่';
      else if (areaOther.length > OTHER_MAX) fields.area = 'ชื่อพื้นที่ยาวเกิน ' + OTHER_MAX + ' ตัวอักษร';
      areaName = areaOther;
    } else if (!area) {
      fields.area = 'กรุณาเลือกพื้นที่';
    } else {
      areaName = area.name;
      areaOther = '';
    }

    if (!locationDetail) fields.locationDetail = 'กรุณาบอกว่าอยู่ตรงไหน';
    else if (locationDetail.length > LOCATION_MAX) fields.locationDetail = 'ยาวเกิน ' + LOCATION_MAX + ' ตัวอักษร';

    if (detail.length > DETAIL_MAX) fields.detail = 'รายละเอียดยาวเกิน ' + DETAIL_MAX + ' ตัวอักษร';

    // ใบงาน 27: ผลกระทบบังคับเลือก (หน้าแอปรุ่นเก่าที่ไม่ส่งช่องนี้ยังแจ้งได้)
    var impacts = null;
    if (input.impacts !== undefined) {
      var ic = validateImpacts(input.impacts);
      if (!ic.ok) fields.impacts = ic.message;
      impacts = ic.value;
    }
    return {
      ok: Object.keys(fields).length === 0,
      fields: fields,
      value: {
        photos: photos,
        asset: asset,
        symptomCode: symptomCode,
        symptomOther: symptomOther,
        areaCode: areaCode,
        equipmentId: equipmentId,
        areaOther: areaOther,
        areaName: areaName,
        locationDetail: locationDetail,
        detail: detail,
        title: jobTitle(asset, symptomLabel),
        symptomLabel: symptomLabel,
        impacts: impacts,
      },
    };
  }

  // รูปต้องเป็น JPEG แบบ data URL ที่ย่อแล้ว (ไม่ใหญ่เกินกำหนด)
  function isPhoto(value) {
    return typeof value === 'string' &&
      value.indexOf(PHOTO_PREFIX) === 0 &&
      value.length > PHOTO_PREFIX.length &&
      value.length <= PHOTO_MAX_CHARS &&
      /^[A-Za-z0-9+/]+=*$/.test(value.slice(PHOTO_PREFIX.length));
  }

  // ---------- Config ----------

  // ค่าตัวเลขในชีต Config (เก็บเป็นข้อความ) ว่างหรือไม่ใช่ตัวเลขบวกใช้ค่าเริ่มต้น
  function configNumber(config, key, fallback) {
    var raw = String((config || {})[key] == null ? '' : config[key]).trim();
    var n = Number(raw);
    return raw !== '' && isFinite(n) && n > 0 ? n : fallback;
  }

  // สวิตช์ TRUE/FALSE ในชีต Config ว่างหรือพิมพ์ผิดใช้ค่าเริ่มต้น
  function configFlag(config, key, fallback) {
    var raw = String((config || {})[key] == null ? '' : config[key]).trim().toUpperCase();
    if (raw === 'TRUE') return true;
    if (raw === 'FALSE') return false;
    return fallback;
  }

  // ---------- โปรแกรมช่วยเปิด Noti (sap-helper 14) ----------

  // สวิตช์ปิดโปรแกรมทั้งระบบ (สเปกข้อ 57): ค่าเริ่มต้นปิด ต้องพิมพ์ TRUE ใน Config เอง
  function helperOn(config) {
    return configFlag(config, 'SAP_HELPER_ON', false);
  }

  // เลขรุ่น "0.3.1" เป็นตัวเลขทีละช่วง [0, 3, 1] · รูปแบบผิดคืน null
  function versionParts(value) {
    var raw = text(value);
    if (!/^\d+(\.\d+)*$/.test(raw)) return null;
    return raw.split('.').map(Number);
  }

  // รุ่นของโปรแกรมใช้ได้ไหม (สเปกข้อ 60): Config SAP_HELPER_MIN_VERSION ว่าง = ทุกรุ่น · เทียบทีละช่วง (1.10 ใหม่กว่า 1.9 · 1.10 = 1.10.0)
  // ไม่ส่งรุ่นหรือรูปแบบผิด = ถือว่าเก่า · คืน { ok, min, message } message บอกคนที่หน้าคอมว่าทำอะไรต่อ
  function helperVersion(config, version) {
    var min = text((config || {}).SAP_HELPER_MIN_VERSION);
    var want = versionParts(min);
    if (!want) return { ok: true, min: '', message: '' };
    var have = versionParts(version);
    var ok = Boolean(have);
    for (var i = 0; ok && i < Math.max(want.length, have.length); i++) {
      var d = (have[i] || 0) - (want[i] || 0);
      if (d) {
        ok = d > 0;
        break;
      }
    }
    return {
      ok: ok,
      min: min,
      message: ok ? '' : 'โปรแกรมรุ่น ' + (text(version) || '(ไม่ทราบ)') + ' เก่ากว่ารุ่นต่ำสุดที่ใช้ได้ (' + min + ') ให้อัปเดตก่อน ระหว่างนี้ดูคิวได้อย่างเดียว',
    };
  }

  // ---------- งานค้าง (ใบงาน 15) ----------

  // สถานะที่ยังไม่จบ (นับค้างได้)
  var OPEN_STATUSES = [JOB_STATUS.PENDING_NOTI, JOB_STATUS.IN_REPAIR, JOB_STATUS.REPAIRED];

  // ---------- ผลกระทบและการประเมินความเร่งด่วน (ใบงาน 27) ----------
  // เก็บในแถว StatusLog (ไม่เพิ่มคอลัมน์): IMPACT Note = "SAFETY,PRODUCTION" หรือ "NONE" (ติ๊กเพิ่มทีละด้าน) · IMPACT_REMOVE Note = ด้านที่เอาออก
  // ASSESS Note = "DEPT:HIGH · หมายเหตุ" · จป: "SAFETY:SERIOUS:PATROL · หมายเหตุ" (ระดับอันตราย:พบจาก · sap-helper 09)
  //   แถวเก่าของ จป "SAFETY:URGENT · หมายเหตุ" (ระดับความเร่งด่วน) ยังอ่านได้
  // แก้ 4 พ.ย. 2026: หัวหน้าแผนกของงานประเมินครั้งเดียวครอบคลุมทุกด้าน (DEPT) · จป ประเมินเพิ่มเฉพาะงานความปลอดภัย (SAFETY)
  //   ระดับต่างกันใช้ระดับที่ด่วนกว่า · หัวหน้ากะ/หัวหน้าแผนกติ๊กเพิ่มหรือเอาออกได้ · ประเมินเก่า PRODUCTION/NCP นับเป็นของหัวหน้าแผนก

  var IMPACT = { SAFETY: 'ความปลอดภัย', PRODUCTION: 'การผลิต', NCP: 'NCP (ของเสีย)' };
  var IMPACT_NONE = 'NONE';
  var IMPACT_NONE_LABEL = 'ไม่กระทบ (งานทั่วไป)';
  var LEVEL = { URGENT: 'ด่วนมาก', HIGH: 'ด่วน', NORMAL: 'ปกติ', LOW: 'ไม่เร่งด่วน' };
  var LEVEL_ORDER = ['URGENT', 'HIGH', 'NORMAL', 'LOW'];
  // กำหนดแก้นับจากเวลาแจ้ง (วัน) ปรับใน Config · ไม่เร่งด่วนไม่มีกำหนด
  var LEVEL_DAYS = { URGENT: ['LEVEL_URGENT_DAYS', 1], HIGH: ['LEVEL_HIGH_DAYS', 3], NORMAL: ['LEVEL_NORMAL_DAYS', 7] };
  // "ผู้ประเมิน:ระดับ[:พบจาก][+ประเมินแทน] · หมายเหตุ" (พบจากมีเฉพาะระดับอันตราย · sap-helper 09 · ประเมินแทน app-simplify 01)
  // กลุ่ม: 1 ผู้ประเมิน · 2 ระดับ · 3 พบจาก · 4 ประเมินแทน (DEPT_HEAD / LEAD) · 5 หมายเหตุ
  var ASSESS_NOTE = /^([A-Z]+):([A-Z]+)(?::([A-Z]+))?(?:\+([A-Z_]+))?(?: · ([\s\S]*))?$/;
  // ผู้ประเมิน (app-simplify 01): หัวหน้าแผนก (การผลิตหรือ NCP · ระดับความเร่งด่วน) และ จป (ความปลอดภัย · ระดับอันตราย)
  var ASSESSOR = { DEPT: 'หัวหน้าแผนก', SAFETY: 'จป' };
  // ประเมินแทน: หัวหน้าแผนกของงานแทน จป ได้ทันที (N12) · หัวหน้ากะของแผนกงานแทนได้ทั้งสองเมื่องานรอเกิน LEAD_ASSESS_HOURS (N13)
  var ASSESS_PROXY = { DEPT_HEAD: 'หัวหน้าแผนก', LEAD: 'หัวหน้ากะ' };
  var ASSESS_SELF = 'SELF';
  var IMPACT_REMOVE = 'IMPACT_REMOVE';

  // sap-helper 09: จป ประเมินระดับอันตราย 5 ระดับ (แทนระดับความเร่งด่วน) · ระบบแปลงเป็นระดับความเร่งด่วนตาม Config
  // "ไม่อันตราย" = ไม่ใช่งานความปลอดภัย: จดการประเมินแล้วเอาผลกระทบความปลอดภัยออก (ไม่แปลงเป็นระดับ)
  // ชื่อที่แสดงเป็นภาษาอังกฤษตามที่เจ้าของเลือก (19 พ.ย. 2026) ไม่มีคำอธิบายใต้ระดับ · รหัสข้างในคงเดิม
  // (ห้ามเปลี่ยนรหัสเป็น HIGH/LOW เพราะชนกับรหัสความเร่งด่วนในแถว ASSESS เก่าของ จป เช่น "SAFETY:HIGH")
  var HAZARD = { CRITICAL: 'Critical', SERIOUS: 'High', MODERATE: 'Medium', MINOR: 'Low', NONE: 'ไม่อันตราย' };
  var HAZARD_ORDER = ['CRITICAL', 'SERIOUS', 'MODERATE', 'MINOR', 'NONE'];
  var HAZARD_NONE = 'NONE';
  // ระดับอันตราย → [ชื่อค่าใน Config, ระดับความเร่งด่วนเริ่มต้น]
  var HAZARD_LEVEL = {
    CRITICAL: ['HAZARD_CRITICAL_LEVEL', 'URGENT'],
    SERIOUS: ['HAZARD_SERIOUS_LEVEL', 'HIGH'],
    MODERATE: ['HAZARD_MODERATE_LEVEL', 'NORMAL'],
    MINOR: ['HAZARD_MINOR_LEVEL', 'LOW'],
  };
  // พบจาก: งานทั่วไปเป็นค่าเริ่มต้น · ค่าอื่นทำให้ชื่องาน SAP ใช้กลุ่ม SE ประเภท AY (sapDraft · sap-helper 11)
  var FOUND_FROM = { GENERAL: 'งานทั่วไป', PATROL: 'Safety Patrol', COMMITTEE: 'คปอ.', PSM: 'PSM', ENV: 'Safety Environment' };
  var FOUND_FROM_ORDER = ['GENERAL', 'PATROL', 'COMMITTEE', 'PSM', 'ENV'];
  var FOUND_FROM_GENERAL = 'GENERAL';

  // ระดับความเร่งด่วนของระดับอันตราย ตาม Config (ว่างหรือพิมพ์ผิดใช้ค่าเริ่มต้น) · ไม่อันตรายหรือไม่รู้จักคืน ''
  function hazardLevel(hazard, config) {
    var map = HAZARD_LEVEL[hazard];
    if (!map) return '';
    var raw = String((config || {})[map[0]] == null ? '' : config[map[0]]).trim().toUpperCase();
    return LEVEL[raw] ? raw : map[1];
  }

  // ตารางแปลงทุกระดับ (ยกเว้นไม่อันตราย) { CRITICAL: 'URGENT', ... } ให้หน้าประเมินบอก "นับเป็น" ตาม Config
  function hazardLevels(config) {
    var out = {};
    Object.keys(HAZARD_LEVEL).forEach(function (h) { out[h] = hazardLevel(h, config); });
    return out;
  }

  // ผลกระทบที่ผู้แจ้งเลือก ต้องมีอย่างน้อย 1 · "ไม่กระทบ" เลือกเดี่ยว คืน { ok, message, value }
  function validateImpacts(value) {
    var codes = (Array.isArray(value) ? value : []).map(text).filter(function (c, i, all) { return c && all.indexOf(c) === i; });
    var known = codes.every(function (c) { return c === IMPACT_NONE || IMPACT[c]; });
    var message = '';
    if (!codes.length) message = 'กรุณาเลือกว่างานนี้ทำให้เกิดอะไร';
    else if (!known) message = 'ผลกระทบไม่ถูกต้อง';
    else if (codes.indexOf(IMPACT_NONE) >= 0 && codes.length > 1) message = 'เลือก "ไม่กระทบ" คู่กับข้ออื่นไม่ได้';
    return { ok: !message, message: message, value: codes };
  }

  // ผู้ใช้คนนี้ประเมินในฐานะ assessor (DEPT / SAFETY) ให้งานนี้ได้ในฐานะอะไร (app-simplify 01):
  //   SELF = ผู้ประเมินตัวจริง: จป (ระดับอันตรายทุกแผนก · ความเร่งด่วนแผนกตัวเอง เพราะ SHE ไม่มีหัวหน้าแผนก) · หัวหน้าแผนกของงาน (ความเร่งด่วน) · แอดมิน
  //   DEPT_HEAD = หัวหน้าแผนกของงานแทน จป ได้ทันที · LEAD = หัวหน้ากะของแผนกงานแทนได้ทั้งสอง เมื่อแจ้งมาครบ LEAD_ASSESS_HOURS (ค่าเริ่มต้น 24)
  //   '' = ไม่มีสิทธิ์
  // คนที่ประเมินแทนทับผลของผู้ประเมินตัวจริงไม่ได้: ประเมินแทนได้เฉพาะช่องที่ยังไม่มีผล หรือผลเดิมเป็นของคนที่ประเมินแทน
  //   ลำดับ ผู้ประเมินตัวจริง > หัวหน้าแผนกแทน > หัวหน้ากะแทน: หัวหน้ากะทับได้แค่ผลของหัวหน้ากะ · หัวหน้าแผนกทับผลของหัวหน้ากะได้
  // info = impactInfo ของงาน (ไม่ส่ง = ถือว่ายังไม่มีผล) · now = เวลาไทย ใช้ตัดสินว่าหัวหน้ากะถึงกำหนดหรือยัง
  function assessRight(user, assessor, job, info, now, config) {
    if (!user || !ASSESSOR[assessor] || !job) return '';
    var role = user.Role;
    if (role === 'ADMIN') return ASSESS_SELF;
    var sameDept = text(user.Department) === text(job.Department);
    if (assessor === 'SAFETY' && role === 'SAFETY') return ASSESS_SELF;
    if (assessor === 'DEPT' && (role === 'DEPT_HEAD' || role === 'SAFETY') && sameDept) return ASSESS_SELF;
    var proxy = '';
    if (assessor === 'SAFETY' && role === 'DEPT_HEAD' && sameDept) proxy = 'DEPT_HEAD';
    else if (role === 'LEAD' && sameDept && leadAssessDue(job, now, config)) proxy = 'LEAD';
    if (!proxy) return '';
    var current = info && info.assessments && info.assessments[assessor];
    if (!current) return proxy;
    return current.proxy === 'LEAD' || (current.proxy === 'DEPT_HEAD' && proxy === 'DEPT_HEAD') ? proxy : '';
  }

  function canAssess(user, assessor, job, info, now, config) {
    return Boolean(assessRight(user, assessor, job, info, now, config));
  }

  // งานแจ้งมากี่ชั่วโมงหัวหน้ากะถึงประเมินแทนได้ (Config LEAD_ASSESS_HOURS · ค่าเริ่มต้น 24)
  function leadAssessHours(config) {
    return configNumber(config, 'LEAD_ASSESS_HOURS', 24);
  }

  // หัวหน้ากะประเมินแทนได้หรือยัง: เวลาแจ้ง + LEAD_ASSESS_HOURS ชั่วโมง (N13 · นับจากเวลาแจ้ง)
  function leadAssessDue(job, now, config) {
    var since = parseTime(job.CreatedAt);
    var at = parseTime(now);
    return since !== null && at !== null && at - since >= leadAssessHours(config) * 3600000;
  }

  // อ่านหมายเหตุแถว ASSESS เป็นช่องมีชื่อ (ที่เดียวที่รู้ลำดับกลุ่มของ ASSESS_NOTE · core metrics และหน้าแอปใช้ร่วมกัน)
  // คืน { assessor, code, foundFrom, proxy, note } หรือ null · assessor แถวเก่า PRODUCTION/NCP (ก่อน 4 พ.ย. 2026) = DEPT
  // code = ระดับอันตราย (จป แถวใหม่) หรือระดับความเร่งด่วน ตามที่จดไว้ · proxy ที่ไม่รู้จักคืน ''
  function parseAssessNote(note) {
    var m = ASSESS_NOTE.exec(String(note == null ? '' : note));
    if (!m) return null;
    return {
      assessor: m[1] === 'PRODUCTION' || m[1] === 'NCP' ? 'DEPT' : m[1],
      code: m[2],
      foundFrom: m[3] || '',
      proxy: ASSESS_PROXY[m[4]] ? m[4] : '',
      note: m[5] || '',
    };
  }

  // ชื่อผู้ประเมินในประวัติ: "หัวหน้าแผนก" · "หัวหน้าแผนก (แทน จป)" · "หัวหน้ากะ (แทนหัวหน้าแผนก)"
  function assessorLabel(assessor, proxy) {
    var real = ASSESSOR[assessor] || assessor;
    return ASSESS_PROXY[proxy] ? ASSESS_PROXY[proxy] + ' (แทน' + (assessor === 'SAFETY' ? ' ' : '') + real + ')' : real;
  }

  // หัวหน้ากะ (แผนกตัวเอง รวม จป) และหัวหน้าแผนกของงาน ติ๊กผลกระทบเพิ่มหรือเอาออกได้ · จป ติ๊กเพิ่มความปลอดภัยได้ทุกแผนก
  // แอดมินทำได้ทุกงาน · ช่างไม่ได้ (เจ้าของตัดสิน 4 พ.ย. 2026)
  function canEditImpact(user, job, impact, adding) {
    if (!user || !IMPACT[impact]) return false;
    if (user.Role === 'ADMIN') return true;
    var sameDept = text(user.Department) === text(job.Department);
    if ((actsAsLead(user) || user.Role === 'DEPT_HEAD') && sameDept) return true;
    return Boolean(adding) && impact === 'SAFETY' && user.Role === 'SAFETY';
  }

  function addHours(time, hours) {
    var t = parseTime(time);
    return t === null ? '' : new Date(t + hours * 3600000).toISOString().slice(0, 19).replace('T', ' ');
  }

  // ผู้ประเมินที่งานนี้ต้องมี (app-simplify 01 · N12.1): หัวหน้าแผนกเมื่อติ๊กการผลิตหรือ NCP · จป เมื่อติ๊กความปลอดภัย
  // ความปลอดภัยอย่างเดียว = จป อย่างเดียว (เดิมหัวหน้าแผนกต้องประเมินทุกงานที่มีผลกระทบ)
  function assessorsFor(impacts) {
    var out = [];
    if (impacts.indexOf('PRODUCTION') >= 0 || impacts.indexOf('NCP') >= 0) out.push('DEPT');
    if (impacts.indexOf('SAFETY') >= 0) out.push('SAFETY');
    return out;
  }

  // ผลกระทบของงานจากประวัติ { impacts, none, assessments, assessors, pending, level, deadline, late }
  // assessments: { DEPT|SAFETY: { level, hazard, foundFrom, proxy, note, at, byUserId } } · proxy = DEPT_HEAD / LEAD เมื่อประเมินแทน · level ของ จป แปลงจาก hazard ตาม Config
  //   (แถวเก่า hazard ว่าง) · foundFrom มีเฉพาะ SAFETY · ไม่อันตรายเอาความปลอดภัยออกจากงานแล้ว จึงไม่อยู่ใน assessors
  // pending = ผู้ประเมินที่ยังไม่ประเมิน · level = ระดับที่ด่วนที่สุดในการประเมินที่ยังใช้อยู่
  // deadline = เวลาแจ้ง + วันของระดับนั้น · late = ยังไม่จบและเลยกำหนด
  function impactInfo(job, logs, now, config) {
    var impacts = [];
    var none = false;
    var assessments = {};
    (logs || []).filter(function (l) { return !l.JobID || l.JobID === job.JobID; })
      .sort(function (a, b) { return String(a.At).localeCompare(String(b.At)); })
      .forEach(function (l) {
        if (l.Action === 'IMPACT') {
          String(l.Note || '').split(',').map(text).forEach(function (c) {
            if (c === IMPACT_NONE) none = !impacts.length;
            else if (IMPACT[c] && impacts.indexOf(c) < 0) {
              impacts.push(c);
              none = false;
              // ติ๊กความปลอดภัยกลับหลัง จป ประเมินว่าไม่อันตราย ต้องประเมินใหม่
              if (c === 'SAFETY' && assessments.SAFETY && assessments.SAFETY.hazard === HAZARD_NONE) delete assessments.SAFETY;
            }
          });
        } else if (l.Action === IMPACT_REMOVE) {
          impacts = impacts.filter(function (c) { return c !== text(l.Note); });
          if (!impacts.length) none = true;
        } else if (l.Action === 'ASSESS') {
          var p = parseAssessNote(l.Note);
          var key = p && p.assessor;
          if (!p || !ASSESSOR[key]) return;
          // แถวเก่าเป็นระดับความเร่งด่วน (ของ จป ถือว่าพบจากงานทั่วไป) · แถวใหม่ของ จป เป็นระดับอันตราย แปลงตาม Config ตอนอ่าน
          var hazard = key === 'SAFETY' && HAZARD[p.code] ? p.code : '';
          if (!hazard && !LEVEL[p.code]) return;
          assessments[key] = {
            level: hazard ? hazardLevel(hazard, config) : p.code,
            hazard: hazard,
            foundFrom: key === 'SAFETY' ? (FOUND_FROM[p.foundFrom] ? p.foundFrom : FOUND_FROM_GENERAL) : '',
            proxy: p.proxy,
            note: p.note,
            at: String(l.At),
            byUserId: l.ByUserID || '',
          };
        }
      });
    var assessors = assessorsFor(impacts);
    var pending = assessors.filter(function (k) { return !assessments[k]; });
    var level = '';
    assessors.forEach(function (k) {
      var a = assessments[k];
      if (a && a.level && (!level || LEVEL_ORDER.indexOf(a.level) < LEVEL_ORDER.indexOf(level))) level = a.level;
    });
    var deadline = '';
    if (LEVEL_DAYS[level]) deadline = addHours(job.CreatedAt, configNumber(config, LEVEL_DAYS[level][0], LEVEL_DAYS[level][1]) * 24);
    var late = Boolean(deadline) && OPEN_STATUSES.indexOf(job.Status) >= 0 && String(now) > deadline;
    return { impacts: impacts, none: none, assessments: assessments, assessors: assessors, pending: pending, level: level, deadline: deadline, late: late };
  }

  // ---------- ประเมินครบก่อนเปิด Noti (sap-helper 10) ----------

  // สิ่งที่รอในข้อความ "รอ ___ ก่อนเปิด Noti"
  var NOTI_GATE_WAIT = { DEPT: 'หัวหน้าแผนกประเมินความเร่งด่วน', SAFETY: 'จป ประเมินระดับอันตราย' };

  // วันเปิดใช้กติกา (Config ASSESS_BEFORE_NOTI_FROM) เป็น YYYY-MM-DD · ว่างหรืออ่านไม่ออก = ยังไม่ใช้ ('')
  // รับเฉพาะ YYYY-MM-DD · ปี พ.ศ. (เกิน 2400) แปลงเป็น ค.ศ. · แบบ ทับ (25/11/2026) ไม่รับ เพราะชีตแต่ละภาษาเรียงวัน/เดือนต่างกัน
  // อ่านไม่ออกไม่เงียบ: notiGate ส่ง error ให้หน้ารายละเอียดงานบอกแอดมิน
  function assessFirstFrom(config) {
    return configDate(config, 'ASSESS_BEFORE_NOTI_FROM');
  }

  // วันที่ใน Config แบบ YYYY-MM-DD (ปี พ.ศ. แปลงให้) · ว่างหรืออ่านไม่ออก = ''
  function configDate(config, key) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text((config || {})[key]));
    if (!m) return '';
    var y = +m[1];
    var mo = +m[2];
    var d = +m[3];
    if (y > 2400) y -= 543;
    var date = new Date(Date.UTC(y, mo - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return '';
    return date.toISOString().slice(0, 10);
  }

  // กติกาใช้กับงานที่แจ้งเวลานี้ไหม (createdAt = YYYY-MM-DD HH:mm:ss) · ใช้ทั้งกับงานเดิมและงานที่กำลังแจ้ง
  function assessFirstApplies(createdAt, config) {
    var from = assessFirstFrom(config);
    return Boolean(from) && String(createdAt || '').slice(0, 10) >= from;
  }

  // ด่านก่อนเปิด Noti ของงาน: { applies, ready, waiting, message, error }
  // applies = กติกาใช้กับงานนี้ (แจ้งตั้งแต่วันเปิดใช้) · ready = ใส่เลข Noti ได้ · waiting = ผู้ประเมินที่ยังค้าง (เฉพาะเมื่อ applies)
  // error = ค่าใน Config พิมพ์ไว้แต่อ่านไม่ออก (กติกายังไม่ใช้) · info = impactInfo ของงาน · งานไม่กระทบพร้อมเสมอ
  function notiGate(job, info, config) {
    var applies = assessFirstApplies(job.CreatedAt, config);
    var waiting = applies ? info.pending.slice() : [];
    var raw = text((config || {}).ASSESS_BEFORE_NOTI_FROM);
    return {
      applies: applies,
      ready: !waiting.length,
      waiting: waiting,
      message: waiting.length ? 'รอ ' + waiting.map(function (k) { return NOTI_GATE_WAIT[k]; }).join(' และ ') + ' ก่อนเปิด Noti' : 'ประเมินครบแล้ว',
      error: raw && !assessFirstFrom(config)
        ? 'Config ASSESS_BEFORE_NOTI_FROM "' + raw + '" อ่านไม่ออก (ต้องพิมพ์แบบ 2026-11-25) กติกาประเมินก่อนเปิด Noti จึงยังไม่ใช้ · แจ้งแอดมิน'
        : '',
    };
  }

  // sap-helper 25 (เจ้าของ 15 ธ.ค. 2026): ด่านประเมินของทางมือถือ ใช้แทน notiGate · ไม่ขึ้นกับ ASSESS_BEFORE_NOTI_FROM
  // รอเฉพาะงานที่ติ๊กความปลอดภัยแล้วยังไม่มีระดับอันตราย · งานอื่นส่งได้เลย (ไม่ประเมิน = Priority Medium)
  function sapPhoneGate(info) {
    var wait = info.pending.indexOf('SAFETY') >= 0;
    return { ready: !wait, message: wait ? 'รอประเมินระดับอันตราย' : '' };
  }

  // ผลของการยังไม่ประเมินความเร่งด่วน (ข้อความใต้ Priority บนหน้าสรุป) · '' = ประเมินครบหรือไม่ต้องประเมิน
  function sapUnassessedNote(info, priority) {
    if (!info.pending.length) return '';
    return (info.level ? 'หัวหน้าแผนกยังไม่ประเมิน จะส่งเป็น ' + priority + ' ตามระดับอันตราย' : 'ยังไม่ประเมิน จะส่งเป็น ' + priority) +
      ' ประเมินทีหลังไม่แก้ใน SAP ให้';
  }

  // คำสั้นของผู้ประเมินที่ค้าง ใช้ในรายการงานที่ต้องทำ ("รอ จป" · "รอหัวหน้าแผนก และ จป")
  var WAIT_SHORT = { DEPT: 'หัวหน้าแผนก', SAFETY: 'จป' };
  function waitingShort(waiting) {
    return waiting.length ? 'รอ ' + waiting.map(function (k) { return WAIT_SHORT[k]; }).join(' และ ') : '';
  }

  // app-simplify 02: แผนกที่ใช้โปรแกรมบนคอมแล้ว (Config SAP_HELPER_DEPTS คั่นด้วยจุลภาค · ว่าง = ยังไม่มี)
  // แผนกในรายชื่อ: มือถือบอกแค่ "ไปเปิด Noti ที่คอมกลาง" · ใส่เลข Noti เองเป็นทางสำรองในหน้ารายละเอียดงาน
  function helperDepartments(config) {
    return text((config || {}).SAP_HELPER_DEPTS).split(',').map(function (d) { return d.trim(); }).filter(Boolean);
  }

  // สวิตช์ใหญ่ SAP_HELPER_ON ปิด = โปรแกรมทุกเครื่องหยุด ทุกแผนกกลับไปใส่เลข Noti ในแอป
  function usesHelper(config, department) {
    var dept = text(department).trim();
    return helperOn(config) && dept !== '' && helperDepartments(config).indexOf(dept) >= 0;
  }

  // ลำดับความด่วนสำหรับเรียงคิว: ด่วนมาก 0 · ด่วน 1 · อื่น ๆ 9
  function levelRank(level) {
    return level === 'URGENT' ? 0 : level === 'HIGH' ? 1 : 9;
  }

  // level = ระดับความเร่งด่วน (หัวหน้าแผนก) หรือระดับอันตราย (จป · มี foundFrom ต่อท้าย) · proxy = DEPT_HEAD / LEAD เมื่อประเมินแทน
  function assessNote(assessor, level, note, foundFrom, proxy) {
    return assessor + ':' + level + (foundFrom ? ':' + foundFrom : '') + (ASSESS_PROXY[proxy] ? '+' + proxy : '') + (note ? ' · ' + note : '');
  }

  // เกณฑ์งานค้างของสถานะ { hours, label } เช่น { 168, '7 วัน' } สถานะที่จบแล้วคืน null
  function slaLimit(status, config) {
    if (status === JOB_STATUS.PENDING_NOTI) {
      var h = configNumber(config, 'SLA_NOTI_HOURS', 24);
      return { hours: h, label: h + ' ชม.' };
    }
    var days = status === JOB_STATUS.IN_REPAIR ? configNumber(config, 'SLA_REPAIR_DAYS', 7)
      : status === JOB_STATUS.REPAIRED ? configNumber(config, 'SLA_CLOSE_DAYS', 3) : null;
    return days === null ? null : { hours: days * 24, label: days + ' วัน' };
  }

  // เวลาที่งานเข้าสถานะปัจจุบันครั้งล่าสุด: แถว StatusLog ล่าสุดที่ ToStatus เป็นสถานะปัจจุบัน และสถานะเปลี่ยนจริง (หรือเป็น CREATE)
  // แถว EDIT (สถานะเดิม = ใหม่) จึงไม่ทำให้เริ่มนับใหม่ · ส่งกลับให้ช่างเริ่มนับใหม่ · ไม่มีประวัติใช้เวลาแจ้ง
  function statusSince(job, logs) {
    var since = '';
    (logs || []).forEach(function (l) {
      if (l.JobID && l.JobID !== job.JobID) return;
      if (l.ToStatus !== job.Status) return;
      if (l.Action !== 'CREATE' && l.FromStatus === l.ToStatus) return;
      if (String(l.At) >= since) since = String(l.At);
    });
    return since || job.CreatedAt;
  }

  // งานค้างไหม: { overdue, since, limit } limit คือข้อความเกณฑ์ เช่น "24 ชม." ใช้บนป้าย "ค้างเกิน 24 ชม."
  // ใบงาน 27: งานที่ประเมินระดับแล้ว เลยกำหนดของระดับนั้นนับเป็นงานค้างด้วย แม้ยังไม่เกินเกณฑ์ปกติของสถานะ
  function overdueInfo(job, logs, now, config) {
    var since = statusSince(job, logs);
    var limit = slaLimit(job.Status, config);
    if (!limit) return { overdue: false, since: since, limit: '' };
    var a = parseTime(since);
    var b = parseTime(now);
    var overdue = a !== null && b !== null && b - a > limit.hours * 3600000;
    if (!overdue) {
      var impact = impactInfo(job, logs, now, config);
      if (impact.late) {
        var days = configNumber(config, LEVEL_DAYS[impact.level][0], LEVEL_DAYS[impact.level][1]);
        return { overdue: true, since: job.CreatedAt, limit: days + ' วัน (' + LEVEL[impact.level] + ')' };
      }
    }
    return { overdue: overdue, since: since, limit: limit.label };
  }

  // ---------- เลข Noti (ใบงาน 10) ----------

  // ตรวจเลข Noti และชื่องาน SAP ตามจำนวนหลักและความยาวใน Config คืน { ok, fields, value }
  // เลข Noti เก็บเป็นข้อความ เลข 0 ข้างหน้าไม่หาย · เว้นวรรคที่พิมพ์มา (เช่น "1004 5678") ตัดออก
  function validateNoti(input, config) {
    input = input || {};
    var digits = configNumber(config, 'NOTI_DIGITS', 8);
    var max = configNumber(config, 'SAP_SHORTTEXT_MAX', 40);
    var notiNo = text(input.notiNo).replace(/\s+/g, '');
    var sap = text(input.sapShortText);
    var fields = {};
    if (!notiNo) fields.notiNo = 'กรุณากรอกเลข Noti';
    else if (!new RegExp('^\\d{' + digits + '}$').test(notiNo)) fields.notiNo = 'เลข Noti ต้องเป็นตัวเลข ' + digits + ' หลัก';
    if (!sap) fields.sapShortText = 'กรุณากรอกชื่องาน SAP';
    else if (sap.length > max) fields.sapShortText = 'ชื่องาน SAP ยาวเกิน ' + max + ' ตัวอักษร';
    return { ok: Object.keys(fields).length === 0, fields: fields, value: { notiNo: notiNo, sapShortText: sap } };
  }

  // งานอื่นที่ยังไม่ยกเลิกซึ่งใช้เลข Noti นี้แล้ว ไม่มีคืน null (เลขของงานที่ยกเลิกแล้วนำมาใช้ใหม่ได้)
  function duplicateNoti(jobs, notiNo, exceptJobId) {
    return (jobs || []).filter(function (j) {
      return j.JobID !== exceptJobId && j.Status !== JOB_STATUS.CANCELLED && text(j.NotiNo) === notiNo;
    })[0] || null;
  }

  // ชื่องาน SAP เริ่มต้น "อะไรเสีย อาการ พื้นที่ ตรงไหน" ไม่เกินความยาวใน Config (ผู้ใช้แก้ได้)
  // ตัดทีละคำ ไม่ตัดกลางคำ (สระและวรรณยุกต์ไทยไม่ขาด) ถ้าคำแรกยาวเกินเองค่อยตัดตามจำนวนตัวอักษร
  function sapShortText(title, areaName, locationDetail, config) {
    var max = configNumber(config, 'SAP_SHORTTEXT_MAX', 40);
    var words = [title, areaName, locationDetail].map(text).join(' ').split(/\s+/).filter(Boolean);
    var out = '';
    for (var i = 0; i < words.length; i++) {
      var next = out ? out + ' ' + words[i] : words[i];
      if (next.length > max) break;
      out = next;
    }
    return out || (words[0] || '').slice(0, max);
  }

  // ---------- ตำแหน่ง เครื่องจักร และรหัสชื่องาน SAP (ใบงาน 31) ----------

  // ค่าในช่อง EquipmentID ของงาน: ผู้แจ้งบอกว่าไม่ใช่เครื่องจักร (อาคาร/สถานที่)
  var NOT_MACHINE = 'NOT_MACHINE';

  // ประเภทงานรั่ว (YY ของ LK) ตามตารางในมาตรฐานชื่องานของโรงงาน (ตัวอย่างในเอกสารที่ขัดกันไม่ใช้)
  var LEAK_TYPES = { RW: 'วัตถุดิบ', FG: 'อาหาร', AR: 'อากาศ', LQ: 'วัตถุดิบเหลว', WT: 'น้ำ', ST: 'ไอน้ำ' };

  // รหัสย่อย (YY) ของแต่ละ main group (XX) ตามตารางในมาตรฐานชื่องาน (เริ่มใช้ 1 ต.ค. 2025) · ไม่รวม CC (Change Control ระบบไม่ร่าง)
  // เจ้าของ 20 พ.ย. 2026: รหัสต้องตามตารางเสมอ แต่ละกลุ่มใช้รหัสย่อยของกลุ่มตัวเองเท่านั้น (ตัวอย่างในเอกสาร SE.ST/SE.WT ไม่มีจริง)
  // sapDraft ต้องสร้างรหัสจากตารางนี้เท่านั้น (เทสต์ไล่ทุกกรณี) · ยกเว้น LK.?? = งานรั่วที่ยังไม่เลือกประเภท ต้องเลือกก่อนใช้
  var SAP_TASK_GROUPS = {
    MC: ['CD', 'FN', 'EG', 'IM', 'PM', 'CM', 'SC', 'RF', 'AM', 'IA', 'EA', 'CC', 'PF', 'MF'],
    LK: ['RW', 'FG', 'AR', 'LQ', 'WT', 'ST'],
    LC: ['PM', 'CM', 'AM', 'IA', 'EA', 'CC'],
    SE: ['SM', 'SP', 'SO', 'SV'],
  };

  // จุดที่ระบบเดารหัสไม่แน่ใจ หัวหน้ากะต้องแตะยืนยันก่อนคัดลอก (ตรวจระดับ 2)
  var SAP_UNSURE = {
    LEAK: 'งานรั่ว: เลือกว่ารั่วอะไร แล้วตรวจรหัส LK',
    NOT_MACHINE: 'งานอาคาร/สถานที่: ตรวจรหัส LC.CM',
    NO_EQUIPMENT: 'ผู้แจ้งไม่ได้เลือกเครื่องจากรายการ: ตรวจเครื่องและรหัส',
    SYMPTOM_OTHER: 'อาการพิมพ์เอง: ตรวจชื่องานและรหัส',
    NO_LOCATION: 'งานนี้ยังไม่มีตำแหน่ง SAP: เลือกตำแหน่ง',
  };

  // ตำแหน่งแม่ของรหัส SAP เช่น X001-PD01-F02-PL1 → X001-PD01-F02 · ห้องใต้ "ตัวแม่" (-XXX-AC01) ข้าม XXX ไปที่ชั้น
  // พื้นที่ชั้นบนสุด (X001-PD01) ไม่มีแม่ คืน ''
  function locationParent(code) {
    var parts = text(code).split('-');
    parts.pop();
    if (parts[parts.length - 1] === 'XXX') parts.pop();
    return parts.length > 1 ? parts.join('-') : '';
  }

  // ตำแหน่งแม่ที่มีอยู่ในรายการจริง: SAP บางที่ไม่มีชั้นแม่ (เช่น ห้องในพื้นที่บำบัดน้ำเสียที่ไม่มีรายการ "ชั้น 1")
  // ไล่ขึ้นไปจนเจอบรรพบุรุษที่มี ไม่เจอเลย = ชั้นบนสุด ('') · ห้องจึงไม่ตกหล่นตอนไล่ชั้น
  function locationParentIn(locations, code) {
    return nearestParent(locationCodes(locations), code);
  }

  function locationCodes(locations) {
    var codes = {};
    (locations || []).forEach(function (l) { codes[l.code] = true; });
    return codes;
  }

  function nearestParent(codes, code) {
    var parent = locationParent(code);
    while (parent && !codes[parent]) parent = locationParent(parent);
    return parent;
  }

  // ตำแหน่งลูกที่เลือกต่อได้ (ไม่แสดง "ตัวแม่" แต่แสดงห้องข้างใต้แทน) · code ว่าง = พื้นที่ชั้นบนสุด
  function locationChildren(locations, code) {
    code = text(code);
    var codes = locationCodes(locations);
    return (locations || []).filter(function (l) {
      return l.code !== code && nearestParent(codes, l.code) === code && !/-XXX$/.test(l.code);
    });
  }

  // เครื่องจักรที่ตำแหน่งนี้และตำแหน่งย่อยทั้งหมด
  function equipmentAt(equipment, code) {
    code = text(code);
    if (!code) return [];
    return (equipment || []).filter(function (e) { return e.location === code || e.location.indexOf(code + '-') === 0; });
  }

  // ---------- ป้าย QR แจ้งซ่อม (ใบงาน 31 หัวข้อ "QR แจ้งซ่อม") ----------
  // ป้ายมีแค่รหัสตำแหน่ง (?page=new&loc=รหัส) ชื่อหาจากชีต Locations ตอนสแกน แก้ชื่อในชีตแล้วป้ายเดิมยังใช้ได้

  // ตำแหน่งจากรหัสบนป้าย · รหัสที่ไม่อยู่ในชีตแล้ว (ลบหรือเปลี่ยนรหัส) คืน null ให้ผู้แจ้งเลือกเอง
  function qrLocation(locations, code) {
    var wanted = text(code);
    if (!wanted) return null;
    return (locations || []).filter(function (l) { return l.code === wanted; })[0] || null;
  }

  // app-simplify 08: ข้อความจาก QR ที่สแกนในแอป → หน้าที่ต้องไป { page: 'new', loc } ป้ายโซน · { page: 'pair-pc' | 'pair-sap', code } หน้าต่างโปรแกรมบนคอม
  // รับเฉพาะลิงก์ของ LIFF แอปนี้ · อย่างอื่นคืน null (ไม่เปิดลิงก์ของคนอื่น)
  function readQr(value, liffId) {
    var m = /^https:\/\/liff\.line\.me\/([A-Za-z0-9-]+)\/?\?([^#]*)/.exec(text(value).trim());
    if (!m || !liffId || m[1] !== liffId) return null;
    var params = {};
    try {
      m[2].split('&').forEach(function (pair) {
        var at = pair.indexOf('=');
        if (at > 0) params[pair.slice(0, at)] = decodeURIComponent(pair.slice(at + 1));
      });
    } catch (e) {
      return null;
    }
    // sap-helper 24: ป้ายทดลอง (guest=1) สแกนในแอปก็ยังเป็นแขก
    if (params.page === 'new' && params.loc) return params.guest === '1' ? { page: 'new', loc: params.loc, guest: '1' } : { page: 'new', loc: params.loc };
    if ((params.page === 'pair-pc' || params.page === 'pair-sap') && params.code) return { page: params.page, code: params.code };
    return null;
  }

  // ใครใช้ป้าย QR ได้ (Config QR_REPORT): ADMIN = ลองเฉพาะแอดมิน (ค่าเริ่มต้น) · ALL = ทุกคนที่แจ้งงานได้ · OFF = ปิด
  function qrReportAllowed(config, user) {
    var mode = text((config || {}).QR_REPORT).toUpperCase();
    if (mode === 'ALL') return true;
    if (mode === 'OFF') return false;
    return Boolean(user) && user.Role === 'ADMIN';
  }

  // ชื่อเครื่องที่แสดง: ชื่อเรียกภาษาไทยก่อน ไม่มีใช้ชื่อ SAP (ตัด "A+_" ที่นำหน้าชื่อเครื่องหลักออก)
  function equipmentLabel(machine) {
    return text(machine.localName) || text(machine.name).replace(/^A\+_/, '');
  }

  // sap-helper 11: Priority จากระดับความเร่งด่วนรวมหลังประเมิน (เกณฑ์ Critical/Non-Critical ของมาตรฐาน) · ค่าที่ไม่อยู่ในนี้ = Medium
  // Required End = วันของกำหนดแก้ในแอป ไม่มีกำหนดแก้ใช้วันเปิด Noti + Config SAP_REQUIRED_END_DAYS (ค่าเริ่มต้น 7)
  // ค่าที่ร่างตอนเปิด Noti ไม่แก้ตามผลประเมินที่เปลี่ยนทีหลัง
  var SAP_HIGH_LEVELS = ['URGENT', 'HIGH'];
  // ประเภท Noti ของงานเครื่องจักรที่พบจากงานทั่วไป: ค่าเริ่มต้น AR (หน้างานใช้ส่วนใหญ่) หัวหน้ากะเปลี่ยนเป็น BM ได้
  var MACHINE_NOTI_TYPES = ['AR', 'BM'];
  // พบจาก (จป ประเมิน · sap-helper 09) → YY ของกลุ่ม SE ตามตารางมาตรฐาน · งานทั่วไปไม่อยู่ในตารางนี้
  var SE_FOUND_FROM = { PATROL: 'SP', COMMITTEE: 'SO', PSM: 'SM', ENV: 'SV' };

  // วันที่ YYYY-MM-DD เป็นรูปแบบที่ SAP ใช้ DD.MM.YYYY
  function sapDate(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }

  // ร่างข้อมูล Noti จากงานตามตารางมาตรฐานชื่องานของโรงงาน (sap-helper 11) ให้หัวหน้ากะตรวจแล้วคัดลอกไป SAP
  // opts: { impacts (รหัสผลกระทบ ไม่รวม NONE), reporterRole, leakType, locationCode, equipmentId, notiType, config, today,
  //         level, deadline, foundFrom (จาก impactInfo หลังประเมิน), reporterEmail, openerEmail }
  //   shortTail = ชื่องานหลังรหัสที่คนยืนยันบนหน้าสรุป (sap-helper 25) · ไม่ส่งระบบร่างให้
  //   locationCode/equipmentId ส่งมาเมื่อหัวหน้ากะเปลี่ยน ไม่ส่งใช้ของงาน · today = วันเปิด Noti (YYYY-MM-DD) ใช้นับ Required End เมื่อไม่มีกำหนดแก้
  //   ตัวเลือกประเภทมีเฉพาะงานเครื่องจักรที่พบจากงานทั่วไป: เริ่ม AR เปลี่ยนเป็น BM ได้ (opts.notiType) · งานอื่นระบบเลือกเอง
  //   Requester E-Mail = อีเมลผู้แจ้ง → อีเมลคนที่เปิด Noti (หัวหน้ากะ) → ว่าง · Reported By และ Coding ไม่ร่าง คนเปิด Noti กรอกใน SAP เอง (เจ้าของ 20 พ.ย. 2026)
  function sapDraft(job, opts) {
    opts = opts || {};
    var config = opts.config || {};
    var max = configNumber(config, 'SAP_SHORTTEXT_MAX', 40);
    var impacts = (opts.impacts || []).filter(function (c) { return IMPACT[c]; });
    var equipmentId = text(opts.equipmentId !== undefined ? opts.equipmentId : job.EquipmentID);
    var notMachine = equipmentId === NOT_MACHINE;
    var leakType = LEAK_TYPES[opts.leakType] ? opts.leakType : '';
    var staff = opts.reporterRole === 'STAFF';
    // กลุ่มชื่องาน (XX) ตามลำดับ: พบจากที่ไม่ใช่งานทั่วไป SE ก่อนทุกกลุ่ม → รั่ว LK → สถานที่ LC → เครื่องจักร MC
    // SE ใช้แค่รหัสย่อยในตาราง SP SO SM SV แม้เป็นงานรั่ว (SE.ST/SE.WT ในตัวอย่างของเอกสารไม่มีจริง · เจ้าของ 20 พ.ย. 2026)
    var se = SE_FOUND_FROM[opts.foundFrom] || '';
    var leak = !se && text(job.SymptomCode) === 'LEAK';
    var machine = !se && !leak && !notMachine;
    var notiType = se ? 'AY' : leak ? (impacts.indexOf('SAFETY') >= 0 ? 'AY' : 'AR') : machine && opts.notiType === 'BM' ? 'BM' : 'AR';
    var xx = se ? 'SE' : leak ? 'LK' : notMachine ? 'LC' : 'MC';
    // เครื่องจักร AR = CM · BM = PF เมื่อกระทบการผลิต ไม่งั้น MF
    var yy = se || (leak ? leakType || '??' : notiType === 'AR' ? 'CM' : (impacts.indexOf('PRODUCTION') >= 0 ? 'PF' : 'MF'));
    var zz = text(config[staff ? 'SAP_ZZ_STAFF' : 'SAP_ZZ_OTHER']) || (staff ? 'AM' : 'MG');
    var unsure = [];
    if (leak) unsure.push('LEAK');
    else if (notMachine) { if (!se) unsure.push('NOT_MACHINE'); }
    else if (!equipmentId) unsure.push('NO_EQUIPMENT');
    // sap-helper 25: คนเห็นและยืนยันชื่องานบนหน้าสรุปแล้ว (shortTail) ใช้ตามนั้น ไม่ถือว่าไม่แน่ใจ
    var shortTail = text(opts.shortTail);
    if (text(job.SymptomCode) === OTHER && !shortTail) unsure.push('SYMPTOM_OTHER');
    var location = text(opts.locationCode !== undefined ? opts.locationCode : job.AreaCode);
    if (!/^[A-Z0-9]+-[A-Z0-9]/.test(location)) {
      location = '';
      unsure.push('NO_LOCATION');
    }
    var code = xx + '.' + yy + '.' + zz + '.';
    var deadlineDate = text(opts.deadline).slice(0, 10);
    var endDays = configNumber(config, 'SAP_REQUIRED_END_DAYS', 7);
    var requiredEnd = sapDate(deadlineDate);
    return {
      code: code,
      notiType: notiType,
      notiTypeChoices: machine ? MACHINE_NOTI_TYPES : [],
      priority: SAP_HIGH_LEVELS.indexOf(opts.level) >= 0 ? 'High' : 'Medium',
      requiredEnd: requiredEnd || (opts.today ? sapDate(addDays(opts.today, endDays)) : ''),
      requiredEndFrom: requiredEnd ? 'DEADLINE' : 'DEFAULT',
      requiredEndDays: endDays,
      requesterEmail: usableEmail(opts.reporterEmail) || usableEmail(opts.openerEmail),
      shortText: code + (shortTail || sapName(job, max - code.length)),
      location: location,
      equipmentId: notMachine ? '' : equipmentId,
      description: [text(job.Detail), text(job.LocationDetail) ? 'ตรงไหน: ' + text(job.LocationDetail) : '', 'จากระบบแจ้งซ่อม ' + job.JobID]
        .filter(Boolean).join(' · '),
      leak: leak,
      leakType: leakType,
      unsure: unsure,
    };
  }

  // ชื่องานหลังรหัส = อะไรเสีย + อาการ (มาตรฐานโรงงาน: อาการอยู่ท้าย) · ยาวเกินให้ตัดชื่อเครื่องแทน อาการต้องอยู่ครบ
  // job.Asset / job.SymptomLabel ไม่มี (งานเก่าหรือหน้าแอปรุ่นเก่า) หรืออาการยาวจนไม่เหลือที่ ใช้ชื่องานตัดทีละคำแบบเดิม
  function sapName(job, room) {
    var asset = text(job.Asset);
    var symptom = text(job.SymptomLabel);
    if (!asset || !symptom) return trimWords(job.Title, room);
    var full = asset + ' ' + symptom;
    if (full.length <= room) return full;
    var assetRoom = room - symptom.length - 1;
    if (assetRoom < 4) return trimWords(full, room);
    return trimWords(asset, assetRoom) + ' ' + symptom;
  }

  // ตัดข้อความทีละคำให้ไม่เกิน max ตัว (ไม่ตัดกลางคำ สระและวรรณยุกต์ไทยไม่ขาด) คำแรกยาวเกินค่อยตัดตามจำนวนตัวอักษร
  function trimWords(value, max) {
    var words = text(value).split(/\s+/).filter(Boolean);
    var out = '';
    for (var i = 0; i < words.length; i++) {
      var next = out ? out + ' ' + words[i] : words[i];
      if (next.length > max) break;
      out = next;
    }
    return out || (words[0] || '').slice(0, max);
  }

  // ---------- เปิด Noti จากโปรแกรมบนคอม (sap-helper 15) ----------

  // รหัสชื่องาน XX.YY.ZZ. ต้องมาจากตาราง SAP_TASK_GROUPS เสมอ (เจ้าของ 20 พ.ย. 2026) · LK.??. (ยังไม่เลือกชนิดงานรั่ว) ไม่ผ่าน
  function sapCodeValid(code) {
    var m = /^([A-Z]{2})\.([A-Z]{2})\.([A-Z0-9]{1,4})\.$/.exec(text(code));
    return Boolean(m) && Boolean(SAP_TASK_GROUPS[m[1]]) && SAP_TASK_GROUPS[m[1]].indexOf(m[2]) >= 0;
  }

  // ช่องของ IW21 แท็บ Basic Data ที่ระบบส่งให้โปรแกรมกรอก (โปรแกรมรู้รหัสช่องจริงของแต่ละชื่อ · ชื่อที่ไม่รู้จัก = หยุด)
  // ไม่มี Reported By และ Coding: คนเปิด Noti กรอกใน SAP เอง (เจ้าของ 20 พ.ย. 2026 · ใบ 11)
  var IW21_FIELD_LABEL = {
    NOTI_TYPE: 'ประเภท',
    SHORT_TEXT: 'Short text',
    FUNC_LOC: 'Functional loc.',
    EQUIPMENT: 'Equipment',
    PRIORITY: 'Priority',
    REQUIRED_END_DATE: 'Required End',
    REQUIRED_END_TIME: 'เวลา Required End',
    BREAKDOWN: 'Breakdown',
    REQUESTER_EMAIL: 'Requester E-mail',
    DESCRIPTION: 'Description',
    // sap-helper 22: แอดมินที่เปิดโหมดแจ้งซ่อม SAP จากมือถือ ระบบกรอกให้ (คนอื่นยังกรอกเอง)
    REPORTED_BY: 'Reported By',
    CODING_GROUP: 'Coding group',
    CODING_CODE: 'Coding',
    CODING: 'Coding',
  };
  // Priority ใน IW21 ของโรงงาน: 1 = Low · 2 = Medium · 3 = High (ใบงาน 08)
  var IW21_PRIORITY = { High: '3', Medium: '2' };
  // เวลาของ Required End · SAP บังคับช่องนี้ และถือว่า 00:00:00 = ว่าง ("Field 'Req. end time' must still be filled"
  // แคปเจ้าของ 10 ธ.ค. 2026) จึงใช้ 23:59:59 = ภายในวันนั้น (เดิม 00:00:00 ตาม Noti จริงใบงาน 11)
  var IW21_END_TIME = '23:59:59';

  // รายการช่องที่โปรแกรมกรอกจากร่าง SAP (sapDraft) · ช่องที่ระบบไม่แน่ใจเว้นว่าง ไม่เดา (สเปกข้อ 38):
  // ไม่มีเครื่อง · ไม่มีตำแหน่ง SAP · อาการพิมพ์เอง (Short text ว่าง ให้คนพิมพ์เอง SAP ไม่ยอมให้ Save จนกว่าจะเติม)
  // breakdown = เครื่องหยุดไหม (ถามเฉพาะ BM) · คืน [{ key, value }] ตามลำดับบนจอ
  // extra (sap-helper 22 ไม่บังคับ): { reportedBy, coding: { group, code } } ที่ sapAutoFill หาได้
  function iw21Fields(draft, breakdown, extra) {
    extra = extra || {};
    var out = [];
    function add(key, value) { if (text(value)) out.push({ key: key, value: text(value) }); }
    add('NOTI_TYPE', draft.notiType);
    if (draft.unsure.indexOf('SYMPTOM_OTHER') < 0) add('SHORT_TEXT', draft.shortText);
    add('FUNC_LOC', draft.location);
    add('EQUIPMENT', draft.equipmentId);
    add('PRIORITY', IW21_PRIORITY[draft.priority]);
    add('REQUIRED_END_DATE', draft.requiredEnd);
    if (draft.requiredEnd) add('REQUIRED_END_TIME', IW21_END_TIME);
    if (draft.notiType === 'BM' && breakdown === true) add('BREAKDOWN', 'X');
    add('REPORTED_BY', extra.reportedBy);
    if (extra.coding) {
      add('CODING_GROUP', extra.coding.group);
      add('CODING_CODE', extra.coding.code);
    }
    add('REQUESTER_EMAIL', draft.requesterEmail);
    add('DESCRIPTION', draft.description);
    return out;
  }

  // ช่องที่ระบบกรอกให้ไม่ได้ (ใช้ร่วมกัน: กล่องต้องกรอกเองบนคอม iw21Manual · เหตุผลบนหน้าสรุป sapReady)
  function sapMissing(draft, extra) {
    extra = extra || {};
    var unsure = function (code) { return draft.unsure.indexOf(code) >= 0; };
    return [
      ['REPORTED_BY', !extra.reportedBy],
      ['CODING', !extra.coding],
      ['EQUIPMENT', unsure('NO_EQUIPMENT')],
      ['FUNC_LOC', unsure('NO_LOCATION')],
      ['SHORT_TEXT', unsure('SYMPTOM_OTHER')],
      ['REQUESTER_EMAIL', !draft.requesterEmail],
    ].filter(function (m) { return m[1]; }).map(function (m) { return m[0]; });
  }

  // sap-helper 25: เหตุผลที่ส่งเข้า SAP จากมือถือยังไม่ได้ [{ key, text }] · ว่าง = ส่งได้
  function sapReady(draft, extra) {
    var why = (extra || {}).why || {};
    var missing = sapMissing(draft, extra);
    var out = [];
    missing.forEach(function (key) {
      if (key === 'REPORTED_BY') {
        out.push({ key: key, text: why.reportedBy || 'ไม่มีชื่อ Reported By ของคุณ ให้แอดมินใส่ในชีต Users (SAPReportedBy) ก่อน' });
      } else if (key === 'CODING') {
        // ไม่ได้เลือกเครื่อง = เหตุเดียวกับ EQUIPMENT ข้างล่าง ไม่บอกซ้ำ
        if (missing.indexOf('EQUIPMENT') < 0) out.push({ key: key, text: 'ไม่มีรหัส Coding: ' + (why.coding || 'ระบบหารหัสไม่ได้') + (text((why.coding || '')).indexOf('ไม่ได้เลือกเครื่อง') >= 0 ? '' : ' · เปิดจากคิวในโปรแกรมบนคอมแทน') });
      } else if (key === 'EQUIPMENT') {
        out.push({ key: key, text: 'งานนี้ไม่ได้เลือกเครื่องจากรายการ' });
      } else if (key === 'FUNC_LOC') {
        out.push({ key: key, text: 'งานนี้ยังไม่มีตำแหน่ง SAP' });
      } else if (key === 'SHORT_TEXT') {
        out.push({ key: key, text: 'อาการพิมพ์เอง ต้องพิมพ์ชื่องานก่อน' });
      } else {
        out.push({ key: key, text: 'ไม่มีอีเมลของผู้แจ้งและของคุณ (Requester E-mail) · เปิดจากคิวในโปรแกรมบนคอมแทน' });
      }
    });
    return out;
  }

  // sap-helper 25: แถวอ่านอย่างเดียวบนหน้าสรุป มาจากช่องชุดเดียวกับที่คอมจะกรอก (iw21Fields)
  // ประเภทที่ให้คนเลือกและ Short text ไม่อยู่ในนี้ (หน้าสรุปมีช่องของตัวเอง) · names = { location, equipment } ชื่อของรหัส
  function sapSummaryRows(draft, extra, names) {
    var v = {};
    iw21Fields(draft, false, extra).forEach(function (f) { v[f.key] = f.value; });
    var named = function (code, name) { return code ? [code, text(name)].filter(Boolean).join(' ') : ''; };
    var out = [];
    function add(key, value) { out.push({ key: key, label: IW21_FIELD_LABEL[key], value: value || 'ยังไม่มี' }); }
    if (!draft.notiTypeChoices.length) add('NOTI_TYPE', v.NOTI_TYPE);
    add('FUNC_LOC', named(v.FUNC_LOC, names.location));
    add('EQUIPMENT', named(v.EQUIPMENT, names.equipment) || (names.notMachine ? 'ไม่ใช่เครื่องจักร (เว้นว่าง)' : ''));
    add('PRIORITY', v.PRIORITY && draft.priority);
    add('REQUIRED_END_DATE', [v.REQUIRED_END_DATE, v.REQUIRED_END_TIME].filter(Boolean).join(' '));
    add('REPORTED_BY', v.REPORTED_BY);
    add('CODING', [v.CODING_GROUP, v.CODING_CODE].filter(Boolean).join(' '));
    add('REQUESTER_EMAIL', v.REQUESTER_EMAIL);
    add('DESCRIPTION', v.DESCRIPTION);
    return out;
  }

  // ช่องที่คนต้องเติมเองในจอ SAP ก่อนกด Save (กล่อง [เปิด] ในโปรแกรม · สเปกข้อ 36)
  // งานรั่วไม่อยู่ในนี้: กล่องให้เลือกชนิดก่อนเริ่มกรอก
  // extra (sap-helper 22): ช่องที่ระบบกรอกให้ไม่อยู่ในกล่อง · ช่องที่หาไม่ได้บอกเหตุผล (extra.why)
  function iw21Manual(draft, extra) {
    extra = extra || {};
    var why = extra.why || {};
    var missing = sapMissing(draft, extra);
    var lacks = function (key) { return missing.indexOf(key) >= 0; };
    var out = [];
    if (!lacks('REPORTED_BY')) {
      // sap-helper 21: ชื่อมาจากชีต Users (จำจากการ Save ครั้งก่อน) คนเห็นจอก่อน Save ให้ตรวจ
      out.push('Reported By: ระบบกรอก ' + extra.reportedBy + ' ให้แล้ว ตรวจว่าเป็นชื่อคุณ');
    } else {
      out.push(why.reportedBy ? 'Reported By: ' + why.reportedBy + ' ใส่ชื่อของคุณแบบ EN.ชื่อ เอง (SAP บังคับ)'
        : 'Reported By: ใส่ชื่อของคุณ (คนเปิด Noti) แบบ EN.ชื่อ (SAP บังคับ ระบบไม่กรอกให้)');
    }
    if (lacks('CODING')) {
      out.push(why.coding ? 'Coding: ' + why.coding + ' เลือกอาการจากรายการของ SAP เอง (SAP บังคับ)'
        : 'Coding: เลือกอาการจากรายการของ SAP (SAP บังคับ ระบบไม่กรอกให้)');
    }
    if (lacks('EQUIPMENT')) out.push('Equipment: ผู้แจ้งไม่ได้เลือกเครื่องจากรายการ ใส่เองถ้ามี');
    if (lacks('FUNC_LOC')) out.push('Functional loc.: งานนี้ยังไม่มีตำแหน่ง SAP ใส่เอง');
    if (lacks('SHORT_TEXT')) out.push('Short text: อาการพิมพ์เอง ระบบเว้นว่างไว้ พิมพ์เอง (ร่าง: ' + draft.shortText + ')');
    if (draft.unsure.indexOf('NOT_MACHINE') >= 0) out.push('Short text: งานอาคาร/สถานที่ ตรวจรหัส ' + draft.code);
    if (lacks('REQUESTER_EMAIL')) out.push('Requester E-mail: ไม่มีอีเมลผู้แจ้งและของคุณ ใส่เอง (SAP บังคับ)');
    // SAP จริง 1 ธ.ค. 2026: ใส่ Reported By แล้วกด Enter SAP เติม Planner Group · Main WorkCtr · ชื่อเครื่องเองจาก Functional loc.
    // โปรแกรมไม่กด Enter ให้: Reported By ยังว่าง SAP จะหยุดที่ช่องบังคับและล็อกช่องอื่นเป็นสีเทา
    out.push('กรอกครบแล้วกด Enter ก่อน: SAP เติม Planner Group และ Main WorkCtr เอง แล้วค่อยกด Save');
    return out;
  }

  // ล็อกการเปิด = แถว StatusLog SAP_LOCK ที่ยังไม่มีผลและยังไม่ครบเวลา (สเปก Implementation Decisions) ไม่ใช่สถานะงาน
  // ผลที่จบล็อก: ไม่ได้บันทึก · หน้าต่างแปลก · หมดเวลา · ได้เลข Noti (ใบ 16)
  var SAP_LOCK_END = ['SAP_NOT_SAVED', 'SAP_ERROR', 'SAP_TIMEOUT', 'SAP_RESULT'];
  // หมายเหตุของ SAP_ERROR ขึ้นต้นด้วยข้อความนี้ = โปรแกรมหยุดหลังหน้าสร้าง Noti ขึ้นแล้ว (คนอาจกด Save เอง หรือปิดหน้าต่างก่อนรู้ผล)
  var SAP_MAYBE_SAVED = 'อาจบันทึกไปแล้ว';

  function sapLockMinutes(config) {
    return configNumber(config, 'SAP_LOCK_MINUTES', 10);
  }

  // ---------- คิว SAP แท็บรอทำใน SAP (sap-helper 17) ----------

  // คำสั่งในแอปที่ต้องทำต่อใน SAP (สเปกข้อ 31) → สิ่งที่ต้องทำใน IW22
  var SAP_TODO_COMMAND = { CLOSE: 'CLOSE', SEND_BACK: 'REJECT', NOT_FIXED: 'REJECT', CANCEL: 'CANCEL' };
  var SAP_TODO_LABEL = { CLOSE: 'ปิด Noti', REJECT: 'reject Noti', CANCEL: 'ยกเลิก Noti' };
  // ชื่อคำสั่งในแอป (ใช้นำหน้าเหตุผล และในประวัติงาน) · เหตุผลที่ถูกข้าม ("ไม่ได้ ... เพราะ___")
  var SAP_TODO_FROM_APP = { CLOSE: 'ปิดงาน', SEND_BACK: 'ส่งกลับ', NOT_FIXED: 'ผู้แจ้งบอกยังไม่หาย', CANCEL: 'ยกเลิก' };
  var SAP_TODO_BECAUSE = { CLOSE: 'ปิดงานแล้ว', SEND_BACK: 'ส่งกลับอีกครั้ง', NOT_FIXED: 'ผู้แจ้งบอกยังไม่หายอีกครั้ง', CANCEL: 'ยกเลิกงานแล้ว' };
  // แถวผล SAP ที่ทำให้คำสั่งออกจากคิว · SAP_DONE = โปรแกรมทำใน IW22 แล้ว (ใบ 18)
  var SAP_TODO_END = ['SAP_DONE', 'SAP_DONE_MANUAL', 'SAP_SKIPPED'];

  // วันเปิดใช้แท็บ (Config SAP_TODO_FROM) · ว่าง = ยังไม่เปิด
  function sapTodoFrom(config) {
    return configDate(config, 'SAP_TODO_FROM');
  }

  // ข้อความในแท็บเมื่อยังไม่ใช้ ('' = ใช้แล้ว)
  function sapTodoNote(config) {
    var raw = text((config || {}).SAP_TODO_FROM);
    if (!raw) return 'ยังไม่เปิดใช้แท็บนี้ (แอดมินพิมพ์วันเริ่มใน Config SAP_TODO_FROM) · ปิด/reject/ยกเลิก Noti ใน SAP เองแบบเดิม';
    if (!sapTodoFrom(config)) return 'Config SAP_TODO_FROM "' + raw + '" อ่านไม่ออก (ต้องพิมพ์แบบ 2026-12-15) แท็บนี้จึงยังไม่ใช้ · แจ้งแอดมิน';
    return '';
  }

  // รายการรอทำใน SAP ของงาน 1 งาน (สเปกข้อ 31–33): คำสั่งล่าสุดใน StatusLog ที่เกิดตั้งแต่วันเปิดใช้ และยังไม่มีผล SAP ตามมา
  // งานไม่มีเลข Noti ไม่มีอะไรทำใน SAP · คืน null หรือ { row, command, label, reason }
  // reason = "ส่งกลับ: ยังซึม" (ปิดงานไม่มีเหตุผล = '')
  function sapTodo(job, logs, config) {
    var from = sapTodoFrom(config);
    if (!from || !text(job.NotiNo)) return null;
    var last = -1;
    (logs || []).forEach(function (l, i) {
      if (Object.prototype.hasOwnProperty.call(SAP_TODO_COMMAND, l.Action)) last = i;
    });
    if (last < 0) return null;
    var row = logs[last];
    if (normalizeTime(row.At).slice(0, 10) < from) return null;
    if (logs.slice(last + 1).some(function (l) { return SAP_TODO_END.indexOf(l.Action) >= 0; })) return null;
    var command = SAP_TODO_COMMAND[row.Action];
    var note = text(row.Note);
    return {
      row: row,
      command: command,
      label: SAP_TODO_LABEL[command],
      reason: row.Action === 'CLOSE' ? '' : SAP_TODO_FROM_APP[row.Action] + (note ? ': ' + note : ''),
    };
  }

  // "คำสั่งส่งกลับ 2026-12-15 10:00 ของ ชื่อคน" ใช้ในหมายเหตุของแถว SAP_SKIPPED และ SAP_DONE_MANUAL
  function sapTodoOrigin(todo, deciderName) {
    return 'คำสั่ง' + SAP_TODO_FROM_APP[todo.row.Action] + ' ' + normalizeTime(todo.row.At).slice(0, 16) + ' ของ ' + deciderName;
  }

  // หมายเหตุแถว SAP_SKIPPED: คำสั่งเก่าถูกแทนด้วยคำสั่งใหม่ (newAction) ก่อนมีคนทำใน SAP (สเปกข้อ 32)
  function sapSkipNote(todo, newAction, notiNo, deciderName) {
    return 'ไม่ได้ ' + todo.label + ' ' + text(notiNo) + ' ใน SAP เพราะ' + SAP_TODO_BECAUSE[newAction] + ' (' + sapTodoOrigin(todo, deciderName) + ')';
  }
  // ---------- sap-helper 19: ตรวจสถานะ SAP รายชั่วโมง ----------
  // สถานะที่โปรแกรมอ่านจากหน้ารายการ Noti เป็นค่ากลาง (โปรแกรมแปลงชื่อสถานะในจอ SAP เอง) · เก็บในชีต Jobs SAPStatus · SAPStatusNoti · SAPStatusAt
  var SAP_STATUS_LABEL = {
    OPEN: 'เปิดอยู่ใน SAP',
    CLOSED: 'ปิดใน SAP แล้ว',
    CANCELLED: 'ยกเลิกใน SAP แล้ว',
    NOT_FOUND: 'ไม่เจอเลข Noti นี้ใน SAP อาจพิมพ์ผิด',
  };
  var SAP_MISMATCH_ADVICE = {
    CLOSED: 'แอปไม่เปลี่ยนสถานะให้เอง · ถามช่างหรือคนที่ปิดใน SAP ว่าซ่อมเสร็จจริงไหม ถ้าเสร็จแล้วให้ช่างแนบรูปหลังซ่อมแล้วปิดงานในแอป',
    CLOSED_REPAIRED: 'แอปไม่เปลี่ยนสถานะให้เอง · ตรวจงานแล้วกดปิดงานในแอปตามปกติ',
    CANCELLED: 'แอปไม่เปลี่ยนสถานะให้เอง · ถามคนที่ยกเลิกใน SAP ถ้ายกเลิกจริงให้กดยกเลิกงานในแอปพร้อมเหตุผล',
    NOT_FOUND: 'แอปไม่เปลี่ยนสถานะให้เอง · ตรวจเลข Noti กับ SAP ถ้าพิมพ์ผิดแจ้งแอดมินให้แก้เลขในชีต Jobs',
  };
  // คำสั่งในแท็บรอทำใน SAP ที่สถานะนี้แปลว่าทำใน SAP แล้ว (reject ดูจากสถานะไม่ได้ จึงรอคนกด)
  var SAP_STATUS_DONE = { CLOSE: 'CLOSED', CANCEL: 'CANCELLED' };
  var SAP_CHECK_MIN_MINUTES = 15;

  // ค่าที่โปรแกรมส่งมา → รหัสที่รู้จัก ('' = ไม่รู้จัก)
  function sapStatusCode(raw) {
    var code = text(raw).toUpperCase();
    return Object.prototype.hasOwnProperty.call(SAP_STATUS_LABEL, code) ? code : '';
  }

  // รอบตรวจ (นาที) จาก Config SAP_CHECK_MINUTES · ว่างหรืออ่านไม่ออก = 60 · ถี่สุด 15
  function sapCheckMinutes(config) {
    return Math.max(SAP_CHECK_MIN_MINUTES, configNumber(config, 'SAP_CHECK_MINUTES', 60));
  }

  // ป้ายสถานะไม่ตรงกับ SAP (สเปกข้อ 52): งานยังไม่จบในแอป แต่เลข Noti ปัจจุบันปิด ยกเลิก หรือหาไม่เจอใน SAP · null = ตรงกันหรือยังไม่เคยตรวจ
  // ผลที่อ่านจากเลข Noti เก่า (แก้เลขแล้ว) ไม่นับ
  function sapMismatch(job) {
    if (OPEN_STATUSES.indexOf(job.Status) < 0) return null;
    var noti = text(job.NotiNo);
    var code = sapStatusCode(job.SAPStatus);
    if (!noti || text(job.SAPStatusNoti) !== noti || !code || code === 'OPEN') return null;
    var advice = code === 'CLOSED' && job.Status === JOB_STATUS.REPAIRED ? 'CLOSED_REPAIRED' : code;
    return { code: code, label: SAP_STATUS_LABEL[code], notiNo: noti, at: normalizeTime(job.SAPStatusAt), advice: SAP_MISMATCH_ADVICE[advice] };
  }

  // รายการในแท็บรอทำใน SAP ที่สถานะที่อ่านได้บอกว่าทำใน SAP แล้ว
  function sapTodoSeenDone(todo, code) {
    return Boolean(todo) && SAP_STATUS_DONE[todo.command] === code;
  }


  // ---------- แจ้งซ่อม SAP จากมือถือ (sap-helper 22 · นำร่องที่แอดมิน) ----------

  // หมายเหตุแถว SAP_REQUEST ของงานแขก (ไม่ผ่านหน้าสรุป · แถวก่อนใบ 25 ก็ใช้คำนี้) และคำในแถว SAP_LOCK ของงานที่คอมรับไปจากคำสั่งจากมือถือ
  var SAP_PHONE_NOTE = 'แจ้งซ่อม SAP จากมือถือ';
  var SAP_PHONE_LOCK = 'สั่งจากมือถือ';
  // sap-helper 25: หมายเหตุแถว SAP_REQUEST ที่ผ่านหน้าสรุปแล้ว และคำนำหน้าชื่องานในหมายเหตุนั้น
  var SAP_CONFIRM_NOTE = 'ยืนยันส่งเข้า SAP จากมือถือ';
  var SAP_CONFIRM_NAME = ' · ชื่องาน ';
  // งานจากมือถือไม่มีเวลาหมด: โปรแกรมเฝ้าจนคนกด Save ยกเลิก หรือปิดหน้าต่าง (เจ้าของ 8 ธ.ค. 2026)
  // ระบบเผื่อไว้ 12 ชม. เผื่อคอมดับหรือโปรแกรมถูกปิดแบบไม่มีผลกลับมา (แล้วขึ้นป้ายแดงแบบเดิม)
  var SAP_PHONE_LOCK_HOURS = 12;
  // อาการที่ใช้รหัส "เสียง/สั่น/ความร้อน สูงผิดปกติ" · อาการอื่นทั้งหมด (รวมอื่น ๆ และรั่ว) ใช้ "เครื่องจักร/อุปกรณ์ ผิดปกติ"
  var SAP_NOISE_SYMPTOMS = ['NOISE', 'HOT', 'VIBRATION'];
  // ช่อง Reported By ของ IW21 ยาวได้ 12 ตัว (ใบ 08)
  var SAP_REPORTED_BY_MAX = 12;

  // สวิตช์โหมดนี้: ต้องเปิดทั้งโปรแกรม (SAP_HELPER_ON) และโหมด (SAP_PHONE_OPEN) · ค่าเริ่มต้นปิด
  function sapPhoneOn(config) {
    return helperOn(config) && configFlag(config, 'SAP_PHONE_OPEN', false);
  }

  // คนนี้ใช้โหมดนี้ได้ไหม (นำร่องเฉพาะแอดมิน เจ้าของ 8 ธ.ค. 2026)
  function sapPhoneUser(user, config) {
    return Boolean(user) && user.Role === 'ADMIN' && sapPhoneOn(config);
  }

  // ตรวจคำตอบบนหน้าสรุป (หน้าจอและ sapConfirm ใช้ตัวเดียวกัน) · ask = ข้อมูลจาก sapPreview { notiTypes, leakTypes, shortText }
  // input { notiType, breakdown, leakType, shortTail } · คำตอบของคำถามที่ไม่ได้ถามไม่ใช้
  function validateSapConfirm(input, ask) {
    input = input || {};
    var fields = {};
    var has = function (list, code) { return list.some(function (x) { return x.code === code; }); };
    var value = { notiType: '', breakdown: null, leakType: '', shortTail: text(input.shortTail).replace(/\s+/g, ' ') };
    if (ask.notiTypes.length) {
      if (has(ask.notiTypes, input.notiType)) value.notiType = input.notiType;
      else fields.notiType = 'เลือก ' + ask.notiTypes.map(function (t) { return t.code; }).join(' หรือ ');
      if (input.notiType === 'BM') {
        if (typeof input.breakdown === 'boolean') value.breakdown = input.breakdown;
        else fields.breakdown = 'ตอบว่าเครื่องหยุดไหม';
      }
    }
    if (ask.leakTypes.length) {
      if (has(ask.leakTypes, input.leakType)) value.leakType = input.leakType;
      else fields.leakType = 'เลือกว่ารั่วอะไรก่อน';
    }
    if (!value.shortTail) fields.shortTail = 'พิมพ์ชื่องาน';
    else if (value.shortTail.length > ask.shortText.max) fields.shortTail = 'ชื่องานยาวเกิน ' + ask.shortText.max + ' ตัวอักษร (ไม่รวมรหัส)';
    return { ok: !Object.keys(fields).length, fields: fields, value: value };
  }

  // หมายเหตุแถว SAP_REQUEST ของการยืนยัน: คนอ่านได้ในประวัติงาน และ sapConfirmAnswers อ่านกลับได้
  // ชื่องานอยู่ท้ายสุดเสมอ (คนพิมพ์เอง มี " · " หรือวงเล็บได้)
  function sapConfirmNote(answers, draft) {
    return SAP_CONFIRM_NOTE + ' · ประเภท ' + draft.notiType +
      (answers.breakdown === null ? '' : answers.breakdown ? ' · เครื่องหยุด' : ' · เครื่องไม่หยุด') +
      (answers.leakType ? ' · รั่ว ' + LEAK_TYPES[answers.leakType] + ' (' + answers.leakType + ')' : '') +
      SAP_CONFIRM_NAME + draft.shortText;
  }

  // คำตอบจากหมายเหตุแถว SAP_REQUEST · confirmed = ผ่านหน้าสรุปแล้ว (งานแขกและแถวก่อนใบ 25 มีแค่ชนิดงานรั่ว)
  function sapConfirmAnswers(note) {
    note = String(note || '');
    var confirmed = note.indexOf(SAP_CONFIRM_NOTE) === 0;
    var at = confirmed ? note.indexOf(SAP_CONFIRM_NAME) : -1;
    var head = at >= 0 ? note.slice(0, at) : note;
    var parts = head.split(' · ');
    var leak = (/\(([A-Z]{2})\)$/.exec(head) || [])[1] || '';
    return {
      confirmed: confirmed,
      notiType: (/ · ประเภท ([A-Z]{2})/.exec(head) || [])[1] || '',
      breakdown: parts.indexOf('เครื่องหยุด') >= 0 ? true : parts.indexOf('เครื่องไม่หยุด') >= 0 ? false : null,
      leakType: LEAK_TYPES[leak] ? leak : '',
      shortTail: at >= 0 ? note.slice(at + SAP_CONFIRM_NAME.length).replace(/^[A-Z]{2}\.[A-Z]{2}\.[A-Z0-9]{1,4}\./, '') : '',
    };
  }

  // คำสั่งจากมือถือล่าสุดของงาน: NONE · WAITING (ยังไม่มีคอมรับ) · OPENING (คอมรับแล้ว ล็อกอยู่) · DONE (จบแล้ว ดูประวัติ)
  // · EDITED (แก้ข้อมูลงานหรือความปลอดภัยเปลี่ยนหลังยืนยันก่อนคอมรับ: ไม่ใช่ข้อมูลที่คนเห็นแล้ว ออกจากคิว ต้องยืนยันใหม่)
  //   ความปลอดภัยเปลี่ยนประเภท Noti และรหัสชื่องานได้ · หัวหน้าแผนกประเมินทีหลังไม่นับ คอมกรอกตามที่ยืนยันไว้ (pcOpenStart)
  // edited = แก้ข้อมูลงานหลังยืนยัน (รวมหลังคอมรับไปแล้ว) ชื่องานที่ยืนยันไว้ใช้ไม่ได้
  // request = แถว SAP_REQUEST · คำตอบบนหน้าสรุปดูที่ sapConfirmAnswers
  function sapPhoneRequest(logs, now, config) {
    var request = null;
    var picked = false;
    var edited = false;
    var safety = false;
    (logs || []).forEach(function (l) {
      if (l.Action === 'SAP_REQUEST') {
        request = l;
        picked = false;
        edited = false;
        safety = false;
      } else if (request && l.Action === 'SAP_LOCK') {
        picked = true;
      } else if (request && l.Action === 'EDIT') {
        edited = true;
      } else if (request && ['IMPACT', IMPACT_REMOVE, 'ASSESS'].indexOf(l.Action) >= 0 && /(^|,)\s*SAFETY\b/.test(String(l.Note || ''))) {
        safety = true;
      }
    });
    var out = Object.assign({ state: 'NONE', request: request, edited: edited }, sapConfirmAnswers(request && request.Note));
    if (!request) return out;
    out.state = edited || safety ? 'EDITED' : 'WAITING';
    if (picked) out.state = sapLockInfo(logs, now, config).state === 'LOCKED' ? 'OPENING' : 'DONE';
    return out;
  }

  // ส่งเข้า SAP จากมือถือได้ไหม (sap-helper 25 · ครั้งแรกและส่งซ้ำใช้ด่านเดียวกัน) · คืน { ok, why }
  // งานเดียวอยู่ในคิวได้ครั้งเดียว · คอมกำลังเปิด = รอผล · อาจบันทึกไปแล้ว = ตรวจใน SAP แล้วเปิดจากคิวที่คอม กัน Noti ซ้ำ
  // orphan = คนที่ยืนยันไว้ใช้ทางมือถือไม่ได้แล้ว ไม่มีคอมมารับ คนอื่นจึงส่งแทนได้
  function sapPhoneSend(job, logs, user, now, config, orphan) {
    var request = sapPhoneRequest(logs, now, config);
    var no = function (why) { return { ok: false, why: why }; };
    if (!sapPhoneUser(user, config)) return no('ส่งเข้า SAP จากมือถือได้เฉพาะแอดมิน ตอนเปิดใช้แจ้งซ่อม SAP จากมือถือ');
    if (!job || job.Status !== JOB_STATUS.PENDING_NOTI || text(job.NotiNo)) return no('งานนี้ไม่ได้รอเปิด Noti แล้ว โหลดหน้าใหม่');
    if (request.state === 'WAITING' && !orphan) return no('งานนี้อยู่ในคิวแล้ว รอคอมรับงาน');
    var lock = sapLockInfo(logs, now, config).state;
    if (lock === 'LOCKED') return no('คอมกำลังเปิดงานนี้อยู่ รอผลก่อน');
    if (lock !== 'NONE') return no('ครั้งก่อนอาจบันทึก Noti ใน SAP ไปแล้ว ตรวจใน SAP ก่อน แล้วเปิดจากคิวที่คอม');
    return { ok: true, why: '' };
  }

  // ---------- แอดมินปิดงานบนมือถือ แล้วคอมปิด Noti ใน SAP เอง (sap-helper 31) ----------

  // คอมรับคำสั่งไปแล้วไม่มีผลกลับมา (คอมดับ) ครบกี่นาทีถือว่าหลุด · แจกให้คอมได้กี่ครั้ง
  // แจกซ้ำได้เพราะโปรแกรมอ่านสถานะใน SAP ก่อนกดเสมอ: ปิดไปแล้วจะไม่กดซ้ำ
  var SAP_CLOSE_LOCK_MINUTES = 10;
  var SAP_CLOSE_TRIES = 2;

  // สวิตช์แยก (ค่าเริ่มต้นปิด) ซ้อนบนโหมดแจ้งซ่อม SAP จากมือถือ
  function sapCloseOn(config) {
    return sapPhoneOn(config) && configFlag(config, 'SAP_PHONE_CLOSE', false);
  }

  function sapCloseUser(user, config) {
    return sapPhoneUser(user, config) && sapCloseOn(config);
  }

  // คนนี้ปิดงานนี้ตอนนี้ แล้วคอมจะปิด Noti ให้ไหม (มีเลข Noti และแท็บรอทำใน SAP เปิดใช้แล้ว)
  function sapCloseWill(job, user, now, config) {
    var from = sapTodoFrom(config);
    return sapCloseUser(user, config) && Boolean(text(job.NotiNo)) && Boolean(from) && normalizeTime(now).slice(0, 10) >= from;
  }

  // คำสั่งปิด Noti ล่าสุดของงาน: NONE · WAITING (รอคอมรับ) · CLOSING (คอมรับแล้ว) · FAILED (คนทำเอง คอมไม่ทำซ้ำ) · DONE
  // row = แถวผล (DONE/FAILED ที่คอมรายงาน) · มีคนกด "ทำใน SAP เองแล้ว" หรือไม่มีรายการรอทำใน SAP แล้ว = NONE
  function sapCloseInfo(job, logs, now, config) {
    var out = { state: 'NONE', request: null, row: null };
    var at = -1;
    (logs || []).forEach(function (l, i) { if (l.Action === 'SAP_CLOSE_REQUEST') at = i; });
    if (at < 0) return out;
    out.request = logs[at];
    var after = logs.slice(at + 1);
    var pick = function (actions) { return after.filter(function (l) { return actions.indexOf(l.Action) >= 0; }); };
    var end = pick(SAP_TODO_END)[0];
    if (end) {
      if (end.Action === 'SAP_DONE') { out.state = 'DONE'; out.row = end; }
      return out;
    }
    var todo = sapTodo(job, logs, config);
    if (!todo || todo.command !== 'CLOSE') return out;
    var failed = pick(['SAP_CLOSE_FAILED']).pop();
    var locks = pick(['SAP_CLOSE_LOCK']);
    var lock = locks[locks.length - 1];
    if (failed) { out.state = 'FAILED'; out.row = failed; }
    else if (lock && normalizeTime(now) < addHours(lock.At, SAP_CLOSE_LOCK_MINUTES / 60)) out.state = 'CLOSING';
    else out.state = locks.length >= SAP_CLOSE_TRIES ? 'FAILED' : 'WAITING';
    return out;
  }

  // ---------- ป้าย QR ทดลองของแขก (sap-helper 24 · เจ้าของ 9 ธ.ค. 2026) ----------

  // หมายเหตุแถว CREATE ของงานแขก (ระบบเขียนเอง แขกพิมพ์ไม่ได้) = เครื่องหมายที่ใช้ยกเลิกอัตโนมัติ
  var GUEST_NOTE = 'แขก (ทดลอง)';
  // หมายเหตุตอนยกเลิกงานแขก (เหตุผล "อื่น ๆ" ตามกติกางานทดสอบ 29 ต.ค. 2026)
  var GUEST_CANCEL_NOTE = 'งานทดสอบ (แขก)';
  var GUEST_PER_HOUR = 10;

  // แอดมินที่แขกยืมชื่อ: Config GUEST_REPORT = อีเมลของแอดมินที่อนุมัติแล้ว (ไม่สนตัวพิมพ์) · ว่าง/ไม่ตรง/แจ้งซ่อม SAP จากมือถือปิด = null (ป้ายทดลองปิด)
  function guestAdmin(users, config) {
    var email = text((config || {}).GUEST_REPORT).toLowerCase();
    if (!email || !sapPhoneOn(config)) return null;
    return (users || []).filter(function (u) {
      return u.Role === 'ADMIN' && u.Status === USER_STATUS.APPROVED && text(usableEmail(u.Email)).toLowerCase() === email;
    })[0] || null;
  }

  // งานนี้เป็นงานแขกไหม (ดูจากแถว CREATE ที่ระบบเขียน)
  function isGuestJob(logs) {
    return (logs || []).some(function (l) { return l.Action === 'CREATE' && text(l.Note) === GUEST_NOTE; });
  }

  // ตำแหน่งของป้ายและตำแหน่งย่อย (รหัสขึ้นต้นด้วย "รหัสป้าย-") · ไม่เจอ = รายการว่าง
  function guestPlace(loc, code) {
    loc = text(loc);
    code = text(code);
    return Boolean(loc) && (code === loc || code.indexOf(loc + '-') === 0);
  }

  // Reported By ที่ใส่ใน SAP ได้: ตัวใหญ่ (SAP เปลี่ยนเอง) 1–12 ตัว ไม่มีช่องว่าง · ไม่ผ่าน = ''
  function sapReportedByName(value) {
    var name = text(value).toUpperCase();
    return name.length <= SAP_REPORTED_BY_MAX && /^[\x21-\x7E]+$/.test(name) ? name : '';
  }

  // ค่าที่ระบบกรอกให้คนที่เปิด Noti (ปิดโปรแกรมทั้งระบบ = {}) · why = เหตุผลที่หาไม่ได้ (กล่องต้องกรอกเองบอกคน)
  // reportedBy (sap-helper 21): ทุกคนที่มีชื่อในชีต Users (SAPReportedBy) ไม่ผูกกับโหมดมือถือ
  // coding { group, code } (sap-helper 22): เฉพาะแอดมินในโหมดแจ้งซ่อม SAP จากมือถือ
  // codingRows = ชีต SapCoding (listSapCoding) · symptomCode/equipmentId ของงาน
  function sapAutoFill(user, job, codingRows, config) {
    if (!user || !helperOn(config)) return {};
    var out = { why: {} };
    var typed = text(user.SAPReportedBy);
    var name = sapReportedByName(typed);
    if (!typed) out.why.reportedBy = '';
    else if (!name) out.why.reportedBy = 'ชื่อในชีต Users (SAPReportedBy) ยาวเกิน 12 ตัวหรือมีช่องว่าง ระบบไม่กรอกให้';
    else out.reportedBy = name;
    if (!sapPhoneUser(user, config)) return out;
    var equipmentId = text(job.EquipmentID);
    if (equipmentId === NOT_MACHINE) {
      var m = /^(\S+)\s+(\S+)$/.exec(text((config || {}).SAP_CODING_NO_MACHINE));
      if (m) out.coding = { group: m[1].toUpperCase(), code: m[2] };
      else out.why.coding = 'งานที่ไม่ใช่เครื่องจักรยังไม่ได้ตั้งรหัส (Config SAP_CODING_NO_MACHINE)';
    } else if (!equipmentId) {
      out.why.coding = 'ผู้แจ้งไม่ได้เลือกเครื่องจากรายการ ระบบหารหัสไม่ได้';
    } else {
      var want = sapEquipmentCode(equipmentId);
      var row = (codingRows || []).filter(function (r) { return sapEquipmentCode(r.equipmentId) === want; })[0];
      var code = row && (SAP_NOISE_SYMPTOMS.indexOf(text(job.SymptomCode)) >= 0 ? text(row.noise) : text(row.fault));
      if (row && text(row.group) && code) out.coding = { group: text(row.group).toUpperCase(), code: code };
      else out.why.coding = 'ไม่มีรหัสของเครื่องนี้ในชีต SapCoding';
    }
    return out;
  }

  // คอมที่รับงานไป จากหมายเหตุของแถวล็อก (SAP_LOCK · SAP_CLOSE_LOCK)
  function sapLockDevice(row) {
    return (/คอม (PC-\d+)/.exec(String(row.Note || '')) || [])[1] || '';
  }

  // สถานะล็อกของงานจากแถวประวัติของงานนั้น (เรียงตามลำดับที่จด) · now = เวลาตอนนี้ (YYYY-MM-DD HH:mm:ss)
  // NONE = เปิดได้ · LOCKED = มีคนกำลังเปิดอยู่ · MAYBE_OPENED = อาจเปิดไปแล้ว (หมดเวลา หรือหยุดหลังหน้าสร้าง Noti ขึ้น) ต้องยืนยันก่อนเปิดซ้ำ
  // timedOut = หมดเวลาแล้วแต่ยังไม่มีแถว SAP_TIMEOUT (ผู้เรียกจดให้) · deviceId = คอมที่ล็อก (จากหมายเหตุของแถวล็อก)
  function sapLockInfo(logs, now, config) {
    var lock = null;
    var end = null;
    var filled = null;
    (logs || []).forEach(function (l) {
      if (l.Action === 'SAP_LOCK') {
        lock = l;
        end = null;
        filled = null;
      } else if (lock && SAP_LOCK_END.indexOf(l.Action) >= 0) {
        end = l;
      } else if (lock && l.Action === 'SAP_FILLED') {
        filled = l;
      }
    });
    if (!lock) return { state: 'NONE', lock: null, end: null, timedOut: false };
    var info = {
      lock: lock,
      end: end,
      filled: filled,
      expiresAt: addHours(lock.At, String(lock.Note || '').indexOf(SAP_PHONE_LOCK) >= 0 ? SAP_PHONE_LOCK_HOURS : sapLockMinutes(config) / 60),
      deviceId: sapLockDevice(lock),
      timedOut: false,
    };
    if (end) {
      var still = end.Action === 'SAP_TIMEOUT' || (end.Action === 'SAP_ERROR' && String(end.Note || '').indexOf(SAP_MAYBE_SAVED) === 0);
      info.state = still ? 'MAYBE_OPENED' : 'NONE';
      return info;
    }
    info.state = String(normalizeTime(now)) < info.expiresAt ? 'LOCKED' : 'MAYBE_OPENED';
    info.timedOut = info.state === 'MAYBE_OPENED';
    return info;
  }

  // ---------- อ่านค่าจริงกลับหลังคนกด Save (sap-helper 16) ----------

  // ช่องที่คนกรอกเองเสมอ (ระบบไม่กรอก · ใบ 15) จดค่าไว้ ไม่นับเป็น "คนแก้"
  var SAP_MANUAL_FIELDS = { REPORTED_BY: 'Reported By', CODING: 'Coding' };
  // ช่องที่เทียบกับค่าที่โปรแกรมกรอก (ลำดับตามจอ) · Planner Group · Main WorkCtr · ชื่อตำแหน่ง/เครื่อง SAP เติมเอง ไม่เทียบ
  var SAP_COMPARE_FIELDS = ['SHORT_TEXT', 'FUNC_LOC', 'EQUIPMENT', 'PRIORITY', 'REQUIRED_END_DATE', 'REQUIRED_END_TIME',
    'BREAKDOWN', 'REQUESTER_EMAIL', 'DESCRIPTION'];

  // ค่าเดียวกันไหม ตามสิ่งที่ SAP ทำกับค่าหลัง Save (ลองกับ SAP จริง 1 ธ.ค. 2026 · mistakes.md ข้อ 32):
  // รหัสและอีเมลเป็นตัวใหญ่ · เครื่องอาจมี 0 นำหน้า · Description ดูที่ sapDescriptionExtra
  function sapSameValue(key, sent, read) {
    if (key === 'FUNC_LOC' || key === 'REQUESTER_EMAIL' || key === 'REPORTED_BY') return text(sent).toUpperCase() === text(read).toUpperCase();
    if (key === 'CODING') return text(sent).replace(/\s+/g, ' ').toUpperCase() === text(read).replace(/\s+/g, ' ').toUpperCase();
    if (key === 'EQUIPMENT') return sapEquipmentCode(sent) === sapEquipmentCode(read);
    return text(sent) === text(read);
  }

  // รหัสเครื่องแบบในชีต Equipment: ตัวเลขล้วนตัด 0 นำหน้า (SAP อาจแสดงเต็ม 18 หลัก)
  function sapEquipmentCode(v) {
    var s = text(v).toUpperCase();
    return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s;
  }

  // Description หลัง Save: SAP ใส่หัวข้อ "วันเวลา ชื่อ (User SAP)" นำหน้าและตัดบรรทัดเอง (เทียบโดยไม่นับช่องว่าง)
  // คืน null = ข้อความที่ส่งไม่อยู่ในนั้น (คนแก้) · '' = ตรง · ข้อความ = สิ่งที่คนพิมพ์ต่อท้าย (ช่องว่างหาย)
  function sapDescriptionExtra(sent, read) {
    var squash = function (v) { return text(v).replace(/\s+/g, ''); };
    var at = squash(read).indexOf(squash(sent));
    if (at < 0) return null;
    return squash(read).slice(at + squash(sent).length);
  }

  // เทียบค่าที่โปรแกรมกรอก (sent) กับค่าที่อ่านจาก IW23 (read) ทั้งคู่เป็น { KEY: value } (สเปกข้อ 45)
  // ช่องที่ไม่ได้อ่าน (ไม่มีใน read) ไม่ตัดสิน แต่บอกชื่อใน unread · คืน { manual, changes, unread }
  // changes: [{ key, label, kind, from, to }] kind: EDITED (คนแก้) · ADDED (คนเติมช่องที่ระบบเว้นว่าง หรือพิมพ์ต่อท้าย Description)
  // · REMOVED (คนลบ) · BY_EQUIPMENT (Functional loc. เปลี่ยนพร้อมเครื่อง: SAP เติมตำแหน่งตามเครื่องได้ จึงไม่ฟันว่าคนแก้ · mistakes.md ข้อ 32)
  // sap-helper 22: Reported By และ Coding ที่โปรแกรมกรอกเอง (sent มี) เทียบเหมือนช่องอื่น ไม่นับเป็น "คนกรอกเอง"
  //   Coding ที่ส่งเป็น CODING_GROUP + CODING_CODE รวมเป็น "กลุ่ม รหัส" แบบที่อ่านจาก IW23
  function sapReadBack(sent, read) {
    sent = Object.assign({}, sent || {});
    read = read || {};
    var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    if (text(sent.CODING_GROUP) || text(sent.CODING_CODE)) sent.CODING = (text(sent.CODING_GROUP) + ' ' + text(sent.CODING_CODE)).trim();
    var manual = Object.keys(SAP_MANUAL_FIELDS).filter(function (k) { return text(read[k]) && !text(sent[k]); })
      .map(function (k) { return { key: k, label: SAP_MANUAL_FIELDS[k], value: text(read[k]) }; });
    var changes = [];
    var unread = [];
    SAP_COMPARE_FIELDS.concat(Object.keys(SAP_MANUAL_FIELDS).filter(function (k) { return text(sent[k]); })).forEach(function (k) {
      var from = text(sent[k]);
      if (!has(read, k)) {
        if (from) unread.push(IW21_FIELD_LABEL[k]);
        return;
      }
      var to = text(read[k]);
      if (!from && !to) return;
      if (k === 'DESCRIPTION' && from && to) {
        var extra = sapDescriptionExtra(from, to);
        if (extra === '') return;
        if (extra) {
          changes.push({ key: k, label: 'Description (พิมพ์ต่อท้าย)', kind: 'ADDED', from: from, to: extra });
          return;
        }
      } else if (from && to && sapSameValue(k, from, to)) {
        return;
      }
      changes.push({ key: k, label: IW21_FIELD_LABEL[k], kind: !from ? 'ADDED' : !to ? 'REMOVED' : 'EDITED', from: from, to: to });
    });
    var equipmentChanged = changes.some(function (c) { return c.key === 'EQUIPMENT' && c.to; });
    changes.forEach(function (c) { if (c.key === 'FUNC_LOC' && c.to && equipmentChanged) c.kind = 'BY_EQUIPMENT'; });
    return { manual: manual, changes: changes, unread: unread };
  }

  // หมายเหตุของแถว SAP_RESULT: ค่าที่คนกรอกเอง แล้วช่องที่คนเติม/แก้/ลบ (ค่ายาวตัดที่ 60 ตัว)
  function sapReadBackNote(diff) {
    var clip = function (v) { v = text(v).replace(/\s+/g, ' '); return v.length > 60 ? v.slice(0, 60) + '…' : v; };
    var parts = [];
    if (diff.manual.length) parts.push('คนกรอกเอง: ' + diff.manual.map(function (m) { return m.label + ' ' + clip(m.value); }).join(' · '));
    var kinds = { ADDED: 'คนเติม', EDITED: 'คนแก้', REMOVED: 'คนลบ', BY_EQUIPMENT: 'SAP เติมตามเครื่อง' };
    Object.keys(kinds).forEach(function (kind) {
      var list = diff.changes.filter(function (c) { return c.kind === kind; });
      if (!list.length) return;
      parts.push(kinds[kind] + ': ' + list.map(function (c) {
        if (kind === 'ADDED') return c.label + ' ' + clip(c.to);
        if (kind === 'REMOVED') return c.label + ' (เดิม ' + clip(c.from) + ')';
        return c.label + ' ' + (c.from ? clip(c.from) + ' → ' : '') + clip(c.to);
      }).join(' · '));
    });
    if (diff.unread.length) parts.push('อ่านไม่เจอในหน้า IW23: ' + diff.unread.join(' · '));
    else if (!diff.changes.length) parts.push('ช่องอื่นตรงกับที่โปรแกรมกรอก');
    return parts.join(' · ');
  }

  // แสดงเลข Noti ทีละ 4 หลัก เช่น 10045678 → "1004 5678"
  function formatNoti(notiNo) {
    return String(notiNo || '').replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  // ---------- รูปหลังซ่อม ยกเลิก และสิทธิ์ตามสถานะ (ใบงาน 11, 13, 14) ----------

  var NOTE_MAX = 300;

  // ปุ่ม "อื่น ๆ" ของบันทึกการซ่อม (ใบงาน 30) มีเสมอและต้องพิมพ์ต่อ
  var REPAIR_PICK_OTHER = { code: OTHER, label: 'อื่น ๆ', needDetail: true };

  // ตรวจรูปหลังซ่อม/หลังแก้ 1–3 รูป และบันทึก (บังคับ) คืน { ok, fields: { photos, note }, value }
  // picks = ปุ่มลัด [{ label, needDetail }] (ใบงาน 30): บันทึกที่จบด้วยคำของปุ่มที่ต้องพิมพ์ต่อ ถือว่ายังไม่ได้พิมพ์ต่อ
  function validateAfterRepair(input, noteMessage, picks) {
    input = input || {};
    var photos = Array.isArray(input.photos) ? input.photos : [];
    var note = text(input.note);
    var fields = {};
    if (!photos.length) fields.photos = 'กรุณาถ่ายรูปอย่างน้อย 1 รูป';
    else if (photos.length > PHOTO_MAX_COUNT) fields.photos = 'แนบรูปได้ไม่เกิน ' + PHOTO_MAX_COUNT + ' รูป';
    else if (!photos.every(isPhoto)) fields.photos = 'รูปไม่ถูกต้อง ลองถ่ายใหม่อีกครั้ง';
    if (!note) fields.note = noteMessage || 'กรุณาบอกว่าซ่อมอะไรไป';
    else if (note.length > NOTE_MAX) fields.note = 'ยาวเกิน ' + NOTE_MAX + ' ตัวอักษร';
    else {
      var bare = (picks || []).filter(function (p) {
        if (!p.needDetail) return false;
        return note === p.label || note.slice(-p.label.length - 1) === ' ' + p.label;
      })[0];
      if (bare) fields.note = 'พิมพ์ต่อจาก "' + bare.label + '" ว่า' + (bare.code === OTHER ? 'ทำอะไรไป' : 'อะไรบ้าง');
    }
    return { ok: Object.keys(fields).length === 0, fields: fields, value: { photos: photos, note: note } };
  }

  // รูปหลังซ่อมเก็บทุกรอบในคอลัมน์ PhotoAfter: รอบคั่นด้วย ; รูปในรอบคั่นด้วย , → [[id, ...], ...]
  function photoRounds(value) {
    return String(value || '').split(';').map(function (round) {
      return round.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    }).filter(function (round) { return round.length; });
  }

  // เหตุผลยกเลิกงาน (SPEC คอลัมน์ CancelReason)
  var CANCEL_REASON = {
    DUPLICATE: 'ซ้ำกับงานอื่น',
    INVALID: 'แจ้งผิด',
    FIXED_NO_NOTI: 'แก้เสร็จหน้างานแล้ว ไม่ต้องเปิด Noti',
    OTHER: 'อื่น ๆ',
  };

  // ผู้ใช้คนนี้ทำอะไรกับงานนี้ได้บ้าง ใช้ทั้งตอนแสดงปุ่มและตอน backend ตรวจสิทธิ์
  // หัวหน้ากะทำได้เฉพาะงานแผนกตัวเอง (ADR 0003) · แอดมินทำได้ทุกงาน
  function jobPermissions(job, user, config) {
    var s = job.Status;
    var admin = user.Role === 'ADMIN';
    var manager = admin || (actsAsLead(user) && job.Department === user.Department);
    var noNoti = configFlag(config, 'ALLOW_CLOSE_WITHOUT_NOTI', true);
    var reasons = [];
    if (manager) {
      reasons = ['DUPLICATE', 'INVALID'];
      if (!noNoti) reasons.push('FIXED_NO_NOTI');
      if (admin) reasons.push('OTHER');
    }
    // ใบงาน 28: ผู้แจ้งที่เปิด Notification ใน SAP เองได้ ใส่เลข Noti ให้งานที่ตัวเองแจ้ง
    var ownNoti = s === JOB_STATUS.PENDING_NOTI && job.ReporterID === user.UserID && canOpenNoti(user);
    // ใบงาน 25 และ 29: ผู้แจ้งที่ไม่ใช่หัวหน้ากะหรือแอดมิน (สองโรลนั้นใช้แก้เสร็จหน้างานและปิดงานเองอยู่แล้ว)
    var ownReporter = job.ReporterID === user.UserID && !admin && !actsAsLead(user);
    return {
      addNoti: (manager && s === JOB_STATUS.PENDING_NOTI) || ownNoti,
      fixOnSite: manager && noNoti && s === JOB_STATUS.PENDING_NOTI,
      cancel: (manager && s === JOB_STATUS.PENDING_NOTI) || (admin && (s === JOB_STATUS.IN_REPAIR || s === JOB_STATUS.REPAIRED)),
      repair: (user.Role === 'TECH' || admin) && s === JOB_STATUS.IN_REPAIR,
      close: manager && s === JOB_STATUS.REPAIRED,
      // ใบงาน 29: ผู้แจ้งยืนยันว่าหายแล้ว/ยังไม่หาย หลังช่างซ่อมเสร็จ (งานแก้เองไม่ต้องยืนยันซ้ำ)
      confirm: ownReporter && s === JOB_STATUS.REPAIRED && Boolean(text(job.NotiNo)),
      // ใบงาน 25: ผู้แจ้งแก้เองแล้วส่งหลักฐาน เฉพาะเมื่อสวิตช์ปิดงานโดยไม่เปิด Noti เปิดอยู่
      selfFix: ownReporter && noNoti && s === JOB_STATUS.PENDING_NOTI,
      // บันทึกการตาม (ใบงาน 21): คนโดนตาม ช่าง Planner และแอดมิน เฉพาะงานกำลังซ่อม
      // app-simplify 03: หัวหน้าแผนก (คนตาม) จดคำตอบที่ได้จากช่างเองได้ เฉพาะงานแผนกตัวเอง (สเปกข้อ 11)
      followUp: (['TECH', 'PLANNER', 'ADMIN'].indexOf(user.Role) >= 0 || (user.Role === 'DEPT_HEAD' && job.Department === user.Department)) &&
        s === JOB_STATUS.IN_REPAIR,
      cancelReasons: reasons,
    };
  }

  // ---------- บันทึกการตาม (ใบงาน 21) ----------

  // แถว StatusLog ของบันทึกการตาม สถานะเดิม = ใหม่ จึงไม่ทำให้นาฬิกางานค้างเริ่มนับใหม่ (statusSince)
  var FOLLOW_UP = 'FOLLOW_UP';
  // มีคำตอบ = มีบันทึกและยังไม่ถึงวันนัด · รอคำตอบ = งานค้างที่ยังไม่มีบันทึก หรือถึงวันนัดแล้ว (GLOSSARY)
  var FOLLOW_UP_STATE = { ANSWERED: 'ANSWERED', AWAITING: 'AWAITING' };
  var FOLLOW_UP_MAX_DAYS = 30;
  // วันนัดตามไกลสุดตามระดับความด่วน (เจ้าของตกลง 4 พ.ย. 2026) · ปกติและยังไม่ประเมิน 7 วัน
  var FOLLOW_UP_DAYS_BY_LEVEL = { URGENT: 1, HIGH: 3, NORMAL: 7, LOW: FOLLOW_UP_MAX_DAYS };

  function followUpMaxDays(level) {
    return FOLLOW_UP_DAYS_BY_LEVEL[level] || 7;
  }
  var DELAY_OTHER_LABEL = 'อื่น ๆ';
  var FOLLOW_UP_NOTE = /^([\s\S]*?) · นัดตาม (\d{4}-\d{2}-\d{2})(?: · ([\s\S]*))?$/;

  // วันที่ YYYY-MM-DD บวก n วัน วันที่ผิดรูปแบบคืน ''
  function addDays(date, n) {
    var t = parseTime(String(date) + ' 00:00:00');
    return t === null ? '' : new Date(t + n * 86400000).toISOString().slice(0, 10);
  }

  // วันที่มีจริง (2026-02-30 ไม่ผ่าน)
  function isDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
  }

  // ตรวจบันทึกการตาม คืน { ok, fields, value: { reason, reasonLabel, note, nextDate } }
  // reasons = [{ code, label, active }] จากชีต DelayReasons · "อื่น ๆ" (OTHER) ใช้ได้เสมอแต่ต้องพิมพ์
  // today = วันที่ไทย YYYY-MM-DD · วันนัดต้องหลังวันนี้และไม่เกิน maxDays (ตามระดับความด่วน ไม่ส่ง = 30 วัน)
  function validateFollowUp(input, reasons, today, maxDays) {
    maxDays = maxDays || FOLLOW_UP_MAX_DAYS;
    input = input || {};
    var code = text(input.reason);
    var note = text(input.note);
    var nextDate = text(input.nextDate);
    var reason = code === OTHER ? { label: DELAY_OTHER_LABEL }
      : (reasons || []).filter(function (r) { return r.active && r.code === code; })[0];
    var fields = {};
    if (!reason) fields.reason = 'กรุณาเลือกเหตุผลที่ช้า';
    if (code === OTHER && !note) fields.note = 'กรุณาบอกว่ารออะไร';
    else if (note.length > NOTE_MAX) fields.note = 'ยาวเกิน ' + NOTE_MAX + ' ตัวอักษร';
    if (!isDate(nextDate)) fields.nextDate = 'กรุณาเลือกวันนัดตาม';
    else if (nextDate <= today) fields.nextDate = 'วันนัดต้องเป็นพรุ่งนี้หรือหลังจากนั้น';
    else if (nextDate > addDays(today, maxDays)) {
      fields.nextDate = 'งานนี้นัดได้ไกลสุด ' + maxDays + ' วันตามความด่วน ถ้ารอนานกว่านั้นให้บันทึกใหม่เมื่อถึงวันนัด';
    }
    return {
      ok: Object.keys(fields).length === 0,
      fields: fields,
      value: { reason: code, reasonLabel: reason ? reason.label : '', note: note, nextDate: nextDate },
    };
  }

  // ข้อความในช่อง Note ของ StatusLog เช่น "รออะไหล่ · นัดตาม 2026-11-08 · สั่งซีลแล้ว" (คนอ่านในชีตเข้าใจ และแยกกลับได้)
  function followUpNote(value) {
    return value.reasonLabel + ' · นัดตาม ' + value.nextDate + (value.note ? ' · ' + value.note : '');
  }

  // บันทึกการตามล่าสุดของรอบกำลังซ่อมปัจจุบัน (หลังถูกส่งกลับเริ่มรอบใหม่) และสภาพการตาม
  // คืน { state: ANSWERED | AWAITING | '', last: { reason, nextDate, note, at, byUserId } | null } · สถานะอื่นไม่มีสภาพการตาม
  function followUpInfo(job, logs, now, config) {
    if (job.Status !== JOB_STATUS.IN_REPAIR) return { state: '', last: null };
    var since = statusSince(job, logs);
    var last = null;
    (logs || []).forEach(function (l) {
      if (l.JobID && l.JobID !== job.JobID) return;
      if (l.Action !== FOLLOW_UP || String(l.At) < since) return;
      if (last && String(l.At) < last.at) return;
      var m = FOLLOW_UP_NOTE.exec(String(l.Note || ''));
      if (m) last = { reason: m[1], nextDate: m[2], note: m[3] || '', at: String(l.At), byUserId: l.ByUserID || '' };
    });
    if (last && last.nextDate > String(now).slice(0, 10)) return { state: FOLLOW_UP_STATE.ANSWERED, last: last };
    var late = overdueInfo(job, logs, now, config).overdue;
    return { state: late ? FOLLOW_UP_STATE.AWAITING : '', last: last };
  }

  // ---------- ผู้แจ้งยืนยันหลังซ่อม (ใบงาน 29) ----------

  // CONFIRMED = ผู้แจ้งกดหายแล้ว · WAITING = ยังไม่ครบเวลา · LATE = เกิน REPORTER_CONFIRM_HOURS แล้วยังไม่กด
  var REPORTER_CONFIRM = { CONFIRMED: 'CONFIRMED', WAITING: 'WAITING', LATE: 'LATE' };

  // สภาพการยืนยันของผู้แจ้งในรอบซ่อมเสร็จปัจจุบัน { state, at } · งานที่ไม่ได้รอยืนยัน (สถานะอื่น หรืองานแก้เองไม่มีเลข Noti) คืน state ว่าง
  function reporterConfirmInfo(job, logs, now, config) {
    if (job.Status !== JOB_STATUS.REPAIRED || !text(job.NotiNo)) return { state: '', at: '' };
    var since = statusSince(job, logs);
    var at = '';
    (logs || []).forEach(function (l) {
      if (l.JobID && l.JobID !== job.JobID) return;
      if (l.Action === 'CONFIRM' && String(l.At) >= since && String(l.At) > at) at = String(l.At);
    });
    if (at) return { state: REPORTER_CONFIRM.CONFIRMED, at: at };
    var a = parseTime(since);
    var b = parseTime(now);
    var late = a !== null && b !== null && b - a > configNumber(config, 'REPORTER_CONFIRM_HOURS', 24) * 3600000;
    return { state: late ? REPORTER_CONFIRM.LATE : REPORTER_CONFIRM.WAITING, at: '' };
  }

  // ---------- สรุปงานค้าง (ใบงาน 16, 17) ----------

  // นับงานค้างจากงานชุดหนึ่ง (กรองแผนกมาก่อนถ้าต้องการ) logs คือ StatusLog ทั้งหมด
  // คืน { open, overdue, byStatus: { สถานะ: { count, overdue } }, byDepartment: { แผนก: จำนวน },
  //       oldest: [งานที่แจ้งมานานสุด 3 งาน], noNotiThisMonth: { แผนก: จำนวน }, awaiting: กำลังซ่อมรอคำตอบ (ใบงาน 21) }
  function summarize(jobs, logs, now, config) {
    var byJob = {};
    (logs || []).forEach(function (l) { (byJob[l.JobID] = byJob[l.JobID] || []).push(l); });
    var month = String(now).slice(0, 7);
    var result = { open: 0, overdue: 0, byStatus: {}, byDepartment: {}, oldest: [], noNotiThisMonth: {}, awaiting: 0 };
    OPEN_STATUSES.forEach(function (s) { result.byStatus[s] = { count: 0, overdue: 0 }; });
    var open = [];
    (jobs || []).forEach(function (j) {
      var dept = j.Department || '-';
      if (j.Status === JOB_STATUS.CLOSED && configFlagValue(j.ClosedWithoutNoti) && String(j.ClosedAt || '').slice(0, 7) === month) {
        result.noNotiThisMonth[dept] = (result.noNotiThisMonth[dept] || 0) + 1;
      }
      if (OPEN_STATUSES.indexOf(j.Status) < 0) return;
      var late = overdueInfo(j, byJob[j.JobID], now, config).overdue;
      result.open++;
      result.byStatus[j.Status].count++;
      if (late) { result.overdue++; result.byStatus[j.Status].overdue++; }
      if (late && followUpInfo(j, byJob[j.JobID], now, config).state === FOLLOW_UP_STATE.AWAITING) result.awaiting++;
      result.byDepartment[dept] = (result.byDepartment[dept] || 0) + 1;
      open.push(j);
    });
    open.sort(function (a, b) { return String(a.CreatedAt).localeCompare(String(b.CreatedAt)); });
    result.oldest = open.slice(0, 3).map(function (j) {
      return { jobId: j.JobID, title: j.Title, status: j.Status, age: ageText(j.CreatedAt, now) };
    });
    return result;
  }

  // ช่อง TRUE/FALSE ในชีต (ช่องติ๊กอ่านออกมาเป็นข้อความ) หรือค่า true
  function configFlagValue(value) {
    return value === true || String(value).toUpperCase() === 'TRUE';
  }

  return {
    ROLES: ROLES,
    REQUESTABLE_ROLES: REQUESTABLE_ROLES,
    USER_STATUS: USER_STATUS,
    ME_STATUS: ME_STATUS,
    ERROR: ERROR,
    ERROR_MESSAGE: ERROR_MESSAGE,
    errorForUserStatus: errorForUserStatus,
    isRole: isRole,
    formatTime: formatTime,
    normalizePhone: normalizePhone,
    phoneForCall: phoneForCall,
    validateRegistration: validateRegistration,
    JOB_STATUS: JOB_STATUS,
    JOB_STATUS_LABEL: JOB_STATUS_LABEL,
    REPORTER_ROLES: REPORTER_ROLES,
    LEAD_ROLES: LEAD_ROLES,
    actsAsLead: actsAsLead,
    ROLE_LABEL: ROLE_LABEL,
    SAP_USER_ROLES: SAP_USER_ROLES,
    OTHER: OTHER,
    TITLE_MAX: TITLE_MAX,
    ASSET_MAX: ASSET_MAX,
    OTHER_MAX: OTHER_MAX,
    LOCATION_MAX: LOCATION_MAX,
    DETAIL_MAX: DETAIL_MAX,
    CLIENT_REQUEST_ID_MAX: CLIENT_REQUEST_ID_MAX,
    PHOTO_MAX_COUNT: PHOTO_MAX_COUNT,
    PHOTO_MAX_SIDE: PHOTO_MAX_SIDE,
    PHOTO_QUALITY: PHOTO_QUALITY,
    PHOTO_PREFIX: PHOTO_PREFIX,
    nextJobId: nextJobId,
    photoFileName: photoFileName,
    jobTitle: jobTitle,
    jobAreaName: jobAreaName,
    ageText: ageText,
    canEditJob: canEditJob,
    validateJob: validateJob,
    parseTime: parseTime,
    normalizeTime: normalizeTime,
    configNumber: configNumber,
    configFlag: configFlag,
    isTrue: configFlagValue,
    OPEN_STATUSES: OPEN_STATUSES,
    slaLimit: slaLimit,
    statusSince: statusSince,
    overdueInfo: overdueInfo,
    validateNoti: validateNoti,
    duplicateNoti: duplicateNoti,
    sapShortText: sapShortText,
    NOT_MACHINE: NOT_MACHINE,
    LEAK_TYPES: LEAK_TYPES,
    SAP_UNSURE: SAP_UNSURE,
    NO_EMAIL: NO_EMAIL,
    locationParent: locationParent,
    locationParentIn: locationParentIn,
    locationChildren: locationChildren,
    equipmentAt: equipmentAt,
    equipmentLabel: equipmentLabel,
    qrLocation: qrLocation,
    readQr: readQr,
    qrReportAllowed: qrReportAllowed,
    sapDraft: sapDraft,
    SAP_TASK_GROUPS: SAP_TASK_GROUPS,
    sapCodeValid: sapCodeValid,
    IW21_FIELD_LABEL: IW21_FIELD_LABEL,
    iw21Fields: iw21Fields,
    iw21Manual: iw21Manual,
    sapReady: sapReady,
    sapSummaryRows: sapSummaryRows,
    SAP_MAYBE_SAVED: SAP_MAYBE_SAVED,
    sapReadBack: sapReadBack,
    sapReadBackNote: sapReadBackNote,
    sapEquipmentCode: sapEquipmentCode,
    sapLockMinutes: sapLockMinutes,
    sapLockInfo: sapLockInfo,
    SAP_PHONE_NOTE: SAP_PHONE_NOTE,
    SAP_PHONE_LOCK: SAP_PHONE_LOCK,
    SAP_PHONE_LOCK_HOURS: SAP_PHONE_LOCK_HOURS,
    sapPhoneOn: sapPhoneOn,
    sapPhoneUser: sapPhoneUser,
    sapPhoneRequest: sapPhoneRequest,
    sapPhoneSend: sapPhoneSend,
    validateSapConfirm: validateSapConfirm,
    sapConfirmNote: sapConfirmNote,
    sapLockDevice: sapLockDevice,
    sapCloseOn: sapCloseOn,
    sapCloseUser: sapCloseUser,
    sapCloseWill: sapCloseWill,
    sapCloseInfo: sapCloseInfo,
    GUEST_NOTE: GUEST_NOTE,
    GUEST_CANCEL_NOTE: GUEST_CANCEL_NOTE,
    GUEST_PER_HOUR: GUEST_PER_HOUR,
    guestAdmin: guestAdmin,
    isGuestJob: isGuestJob,
    guestPlace: guestPlace,
    sapAutoFill: sapAutoFill,
    sapReportedByName: sapReportedByName,
    usableEmail: usableEmail,
    emailRequired: emailRequired,
    missingEmailWarning: missingEmailWarning,
    sapDate: sapDate,
    formatNoti: formatNoti,
    NOTE_MAX: NOTE_MAX,
    validateAfterRepair: validateAfterRepair,
    REPAIR_PICK_OTHER: REPAIR_PICK_OTHER,
    photoRounds: photoRounds,
    CANCEL_REASON: CANCEL_REASON,
    sapTodo: sapTodo,
    sapTodoNote: sapTodoNote,
    sapTodoOrigin: sapTodoOrigin,
    sapSkipNote: sapSkipNote,
    SAP_STATUS_LABEL: SAP_STATUS_LABEL,
    sapStatusCode: sapStatusCode,
    sapCheckMinutes: sapCheckMinutes,
    sapMismatch: sapMismatch,
    sapTodoSeenDone: sapTodoSeenDone,
    SAP_TODO_LABEL: SAP_TODO_LABEL,
    jobPermissions: jobPermissions,
    canOpenNoti: canOpenNoti,
    IMPACT: IMPACT,
    IMPACT_NONE: IMPACT_NONE,
    IMPACT_NONE_LABEL: IMPACT_NONE_LABEL,
    LEVEL: LEVEL,
    LEVEL_ORDER: LEVEL_ORDER,
    LEVEL_DAYS: LEVEL_DAYS,
    validateImpacts: validateImpacts,
    ASSESSOR: ASSESSOR,
    HAZARD: HAZARD,
    HAZARD_ORDER: HAZARD_ORDER,
    HAZARD_NONE: HAZARD_NONE,
    FOUND_FROM: FOUND_FROM,
    FOUND_FROM_ORDER: FOUND_FROM_ORDER,
    FOUND_FROM_GENERAL: FOUND_FROM_GENERAL,
    ASSESS_NOTE: ASSESS_NOTE,
    hazardLevel: hazardLevel,
    hazardLevels: hazardLevels,
    IMPACT_REMOVE: IMPACT_REMOVE,
    canAssess: canAssess,
    assessRight: assessRight,
    leadAssessHours: leadAssessHours,
    parseAssessNote: parseAssessNote,
    assessorLabel: assessorLabel,
    ASSESS_PROXY: ASSESS_PROXY,
    ASSESS_SELF: ASSESS_SELF,
    canEditImpact: canEditImpact,
    assessorsFor: assessorsFor,
    impactInfo: impactInfo,
    assessFirstFrom: assessFirstFrom,
    waitingShort: waitingShort,
    helperDepartments: helperDepartments,
    usesHelper: usesHelper,
    assessFirstApplies: assessFirstApplies,
    notiGate: notiGate,
    sapPhoneGate: sapPhoneGate,
    sapUnassessedNote: sapUnassessedNote,
    helperOn: helperOn,
    helperVersion: helperVersion,
    levelRank: levelRank,
    assessNote: assessNote,
    REPORTER_CONFIRM: REPORTER_CONFIRM,
    reporterConfirmInfo: reporterConfirmInfo,
    FOLLOW_UP: FOLLOW_UP,
    FOLLOW_UP_STATE: FOLLOW_UP_STATE,
    FOLLOW_UP_MAX_DAYS: FOLLOW_UP_MAX_DAYS,
    followUpMaxDays: followUpMaxDays,
    DELAY_OTHER_LABEL: DELAY_OTHER_LABEL,
    addDays: addDays,
    validateFollowUp: validateFollowUp,
    followUpNote: followUpNote,
    followUpInfo: followUpInfo,
    summarize: summarize,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Core;
