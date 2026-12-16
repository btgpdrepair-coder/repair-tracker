/**
 * หน้าจอ LIFF ทั้งแอป (HTML + JavaScript ล้วน ไม่มี framework ตามกติกาทางเทคนิคข้อ 8)
 *
 * การแยกหน้า: ใช้พารามิเตอร์ ?page= เช่น https://liff.line.me/{liffId}?page=register
 * (GitHub Pages เปิด path ย่อยของแอปหน้าเดียวไม่ได้ จึงไม่ใช้ /register แบบในตารางของสเปก)
 *
 * ลำดับตอนเปิดแอป: เปิด LIFF → ล็อกอินถ้าเปิดนอก LINE → เรียก me → เลือกหน้าตามสถานะผู้ใช้
 */
(function () {
  var CONFIG = window.APP_CONFIG || {};

  var STATUS_LABEL = {
    NOT_REGISTERED: ['ยังไม่ได้ลงทะเบียน', 'warn'],
    PENDING: ['รอแอดมินอนุมัติ', 'warn'],
    APPROVED: ['ใช้งานได้', 'ok'],
    REJECTED: ['คำขอไม่ผ่าน', 'err'],
    DISABLED: ['ถูกระงับ', 'err'],
  };

  // ชื่อโรลชุดเดียวกับที่ระบบส่งให้โปรแกรมบนคอม (gas/core.js)
  var ROLE_LABEL = Core.ROLE_LABEL;

  // คำอธิบายโรลในหน้าลงทะเบียน (ตาม mockup)
  var ROLE_HINT = {
    STAFF: 'แจ้งงานพร้อมรูป และดูงานของตัวเอง',
    LEAD: 'เปิด Noti ใน SAP ยกเลิก และปิดงาน ของแผนกตัวเอง',
    PLANNER: 'ดูสรุปงานค้างทั้งหมด',
    TECH: 'ดูงานรอซ่อม และแนบรูปหลังซ่อม',
    SAFETY: 'ประเมินงานที่กระทบความปลอดภัย ทุกแผนก และทำงานหัวหน้ากะของแผนกตัวเอง',
    DEPT_HEAD: 'ดูงานของแผนกตัวเอง (หัวหน้าแผนกผลิตประเมินงานที่กระทบการผลิตและ NCP)',
    DIRECTOR: 'ดูภาพรวมงานซ่อมทุกแผนก',
  };

  // ข้อความแจ้งเรื่องข้อมูล ตามหัวข้อ "กติกาหน้าจอ" ในสเปก
  var CONSENT_TEXT = 'ระบบนี้เป็นโครงการนำร่องติดตามงานซ่อม เก็บชื่อจริง แผนก เบอร์มือถือ บัญชี LINE และรูปที่คุณถ่าย เพื่อใช้ติดตามงานซ่อมเท่านั้น ผู้ที่เห็นข้อมูลคือผู้ใช้ในระบบตามสิทธิ์ของแต่ละโรล ข้อมูลจะถูกลบหรือย้ายเข้าระบบบริษัทเมื่อจบโครงการ ถ้าต้องการให้ลบข้อมูล ติดต่อแอดมิน';

  // ---------- ส่วนช่วยสร้างหน้าจอ ----------

  // สร้าง element พร้อมคลาสและข้อความ
  function el(tag, className, textContent) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (textContent !== undefined) node.textContent = textContent;
    return node;
  }

  // ล้างเนื้อหาหน้า แล้วตั้งข้อความใต้ชื่อแอปด้านบน
  function screen(subtitle) {
    document.getElementById('subtitle').textContent = subtitle;
    var main = document.getElementById('app');
    main.innerHTML = '';
    return main;
  }

  function row(name, valueNode) {
    var div = el('div', 'row');
    div.appendChild(el('span', '', name));
    div.appendChild(valueNode);
    return div;
  }

  function badge(value, kind) {
    return el('span', 'badge ' + kind, value);
  }

  // ---------- คุยกับ backend ----------

  // เรียกคำสั่ง API 1 คำสั่ง ส่ง ID token ไปทุกครั้ง (backend ไม่เชื่อ userId จากหน้าจอ)
  function api(action, payload) {
    var key = requestKey(action, payload);
    if (prefetched[key]) {
      var ready = prefetched[key];
      delete prefetched[key];
      return ready;
    }
    return callApi(action, payload);
  }

  function callApi(action, payload) {
    return fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, idToken: liff.getIDToken(), payload: payload || {} }),
    }).then(function (res) { return res.json(); });
  }

  function requestKey(action, payload) {
    return action + ' ' + JSON.stringify(payload || {});
  }

  // โหลดข้อมูลของหน้าที่จะเปิดไปพร้อมกับคำขอ me ไม่ต้องรอทีละรอบ (Apps Script ตอบราว 1.5–2 วินาทีต่อคำขอ)
  // หน้าจอเรียก api() คำสั่งเดียวกันทีหลังก็ได้ผลชุดนี้ทันที · ผู้ใช้ไม่มีสิทธิ์ backend ตอบ error เองและผลนี้ไม่ถูกใช้
  var prefetched = {};
  var PAGE_DATA = {
    my: ['listMyJobs'],
    new: ['reportOptions'],
    users: ['listUsers'],
    manage: ['listUsers'],
    devices: ['listDevices'],
    all: ['listJobs', { view: 'all' }],
    todo: ['todo'],
    overview: ['overview'],
    'queue-noti': ['listJobs', { view: 'noti' }],
    'queue-close': ['listJobs', { view: 'close' }],
    'queue-repair': ['listJobs', { view: 'repair' }],
  };
  function prefetchPage() {
    var params = new URLSearchParams(window.location.search);
    var page = params.get('page') || '';
    // sap-helper 24: ป้ายทดลองของแขก ใช้ guestOptions (แขกเรียก reportOptions ไม่ได้)
    if (params.get('guest') === '1') return;
    var request = page === 'job' ? ['jobDetail', { jobId: params.get('id') }] : PAGE_DATA[page];
    // หน้าจัดการแท็บคอมหรือ User SAP ใช้รายการคอม ไม่ใช่รายชื่อผู้ใช้
    if (page === 'manage' && /^(pc|sap)$/.test(params.get('tab') || '')) request = PAGE_DATA.devices;
    if (!request) return;
    var pending = callApi(request[0], request[1]);
    pending.catch(function () { /* หน้าที่ใช้ผลนี้จัดการ error เอง */ });
    prefetched[requestKey(request[0], request[1])] = pending;
  }

  // ---------- หน้าต่าง ๆ ----------

  // หน้าแสดงข้อผิดพลาด
  function showError(message) {
    var main = screen('เกิดข้อผิดพลาด');
    var card = el('section', 'card');
    card.appendChild(el('p', 'error', message));
    main.appendChild(card);
  }

  // หน้าสถานะ: ใช้กับคนที่รออนุมัติ ถูกระงับ และหน้าแรกชั่วคราวของผู้ใช้ที่อนุมัติแล้ว
  function showStatus(me, note) {
    var label = STATUS_LABEL[me.status] || [me.status, 'warn'];
    var main = screen(label[0]);
    var card = el('section', 'card');
    card.appendChild(el('h1', '', 'สวัสดี ' + (me.lineName || '')));
    card.appendChild(row('สถานะ', badge(label[0], label[1])));
    if (me.role) card.appendChild(row('โรล', el('span', '', ROLE_LABEL[me.role] || me.role)));
    if (me.realName) card.appendChild(row('ชื่อจริง', el('span', '', me.realName)));
    if (note) card.appendChild(el('p', 'muted', note));
    main.appendChild(card);
  }

  // หน้าลงทะเบียน (ตาม mockup Register.html)
  // departments คือรายชื่อแผนกจากชีต Departments (คำสั่ง listDepartments)
  function showRegister(me, departments) {
    var main = screen('ลงทะเบียนใช้งาน');
    var form = el('form', 'card');
    form.noValidate = true;

    form.appendChild(el('h1', '', 'สวัสดี ' + (me.lineName || '')));
    form.appendChild(el('p', 'muted', 'ครั้งแรกที่ใช้งาน กรอกข้อมูลให้แอดมินอนุมัติ อนุมัติแล้วเมนูในแชทจะเปลี่ยนตามโรล'));
    if (me.status === 'REJECTED') {
      form.appendChild(el('p', 'error', 'คำขอครั้งก่อนไม่ผ่าน แก้ข้อมูลแล้วส่งใหม่ได้ หรือติดต่อแอดมิน'));
    }

    var realName = field(form, 'realName', 'ชื่อ-นามสกุลจริง', input('text', 'ใช้ชื่อเดียวกับในบัตรพนักงาน'));
    var department = field(form, 'department', 'แผนก', select(departments));
    var phone = field(form, 'phone', 'เบอร์มือถือ', input('tel', '0812345678'));
    phone.inputMode = 'numeric';
    phone.maxLength = 12;
    form.querySelector('[data-field="phone"]').appendChild(el('small', 'muted', 'หัวหน้ากะและช่างใช้โทรถามอาการ คนอื่นไม่เห็นเบอร์นี้'));

    // ใบงาน 31: อีเมล หรือติ๊ก "ไม่มีอีเมล" (ติ๊กแล้วช่องอีเมลปิด) เก็บไว้ใช้ตอนเปิด Noti ใน SAP ภายหลัง
    var email = field(form, 'email', 'อีเมล', input('email', 'name@example.com'));
    email.autocomplete = 'email';
    var emailBox = form.querySelector('[data-field="email"]');
    var noEmailLabel = el('label', 'choice');
    var noEmail = document.createElement('input');
    noEmail.type = 'checkbox';
    noEmailLabel.appendChild(noEmail);
    noEmailLabel.appendChild(el('span', '', 'ไม่มีอีเมล'));
    emailBox.insertBefore(noEmailLabel, emailBox.querySelector('.field-error'));
    noEmail.addEventListener('change', function () {
      email.disabled = noEmail.checked;
      if (noEmail.checked) email.value = '';
    });
    // sap-helper 04: หัวหน้ากะและ จป ต้องใส่อีเมล ซ่อนช่อง "ไม่มีอีเมล" และบอกเหตุผลใต้ช่อง
    // (.choice อยู่หลัง .hidden ใน style.css จึงซ่อนด้วย style.display เหมือนช่อง SAP ด้านล่าง)
    var emailHint = el('small', 'muted', 'หัวหน้ากะและ จป ต้องใส่อีเมล ใช้กรอกผู้แจ้งใน SAP แทนเมื่อคนแจ้งไม่มีอีเมล');
    emailHint.style.display = 'none';
    emailBox.insertBefore(emailHint, noEmailLabel);
    function syncEmailRule() {
      var required = Core.emailRequired(roleSelect.value);
      noEmailLabel.style.display = required ? 'none' : '';
      emailHint.style.display = required ? '' : 'none';
      if (required && noEmail.checked) {
        noEmail.checked = false;
        email.disabled = false;
      }
    }

    // โรลที่ขอเป็นดรอปดาวน์ (เจ้าของขอ 31 ต.ค. 2026 · หน้าสั้นลง) คำอธิบายของโรลที่เลือกขึ้นใต้ช่อง
    var roleSelect = document.createElement('select');
    var roleEmpty = el('option', '', 'เลือกโรล');
    roleEmpty.value = '';
    roleSelect.appendChild(roleEmpty);
    Object.keys(ROLE_HINT).forEach(function (role) {
      var option = el('option', '', ROLE_LABEL[role]);
      option.value = role;
      roleSelect.appendChild(option);
    });
    field(form, 'requestedRole', 'โรลที่ขอ', roleSelect);
    var roleHint = el('small', 'muted', '');
    roleSelect.parentNode.insertBefore(roleHint, roleSelect.nextSibling);
    roleSelect.addEventListener('change', function () { roleHint.textContent = ROLE_HINT[roleSelect.value] || ''; });
    roleSelect.addEventListener('change', syncEmailRule);

    var consentBox = el('div', 'field consent');
    consentBox.dataset.field = 'consent';
    consentBox.appendChild(el('p', 'notice', CONSENT_TEXT));
    var consentLabel = el('label', 'choice');
    var consent = document.createElement('input');
    consent.type = 'checkbox';
    consentLabel.appendChild(consent);
    consentLabel.appendChild(el('span', '', 'รับทราบ'));
    consentBox.appendChild(consentLabel);
    consentBox.appendChild(el('small', 'field-error'));

    // ใบงาน 28: คนที่เปิด Notification ใน SAP เองได้ ติ๊กไว้ จะใส่เลข Noti ให้งานที่ตัวเองแจ้งได้หลังอนุมัติ
    var sapLabel = el('label', 'choice');
    var canNoti = document.createElement('input');
    canNoti.type = 'checkbox';
    sapLabel.appendChild(canNoti);
    var sapText = el('span', 'choice-text');
    sapText.appendChild(el('strong', '', 'ฉันเปิด Notification ใน SAP เองได้'));
    sapText.appendChild(el('small', '', 'ไม่บังคับ · ติ๊กแล้วใส่เลข Noti ให้งานที่ตัวเองแจ้งได้ ไม่ต้องรอหัวหน้ากะ'));
    sapLabel.appendChild(sapText);
    // มีผลเฉพาะพนักงานหน้างาน จึงขึ้นเฉพาะตอนเลือกโรลนี้ (หัวหน้ากะใส่เลข Noti ได้อยู่แล้ว โรลอื่นแจ้งงานไม่ได้)
    sapLabel.style.display = 'none';
    roleSelect.addEventListener('change', function () {
      sapLabel.style.display = roleSelect.value === 'STAFF' ? '' : 'none';
    });
    form.appendChild(sapLabel);
    form.appendChild(consentBox);

    var submit = el('button', 'primary', 'ส่งคำขอ');
    submit.type = 'submit';
    form.appendChild(submit);
    var formError = el('p', 'error hidden');
    form.appendChild(formError);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var payload = {
        realName: realName.value,
        department: department.value,
        phone: phone.value,
        requestedRole: roleSelect.value,
        consent: consent.checked,
        canNoti: roleSelect.value === 'STAFF' && canNoti.checked,
        email: email.value,
        noEmail: noEmail.checked,
      };
      // ตรวจในเครื่องก่อนด้วยกติกาชุดเดียวกับ backend จะได้เห็นข้อผิดทันที
      var check = Core.validateRegistration(payload, departments);
      showFieldErrors(form, check.fields);
      if (!check.ok) return;

      submit.disabled = true;
      submit.textContent = 'กำลังส่ง…';
      formError.classList.add('hidden');
      api('register', payload)
        .then(function (res) {
          if (res.ok) {
            showStatus({ status: 'PENDING', lineName: me.lineName, realName: payload.realName.trim() },
              'ส่งคำขอแล้ว รอแอดมินอนุมัติ เมื่ออนุมัติแล้วเมนูในแชทจะเปลี่ยนตามโรล');
            return;
          }
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          formError.textContent = res.error.message;
          formError.classList.remove('hidden');
        })
        .catch(function () {
          formError.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดส่งอีกครั้ง';
          formError.classList.remove('hidden');
        })
        .then(function () {
          submit.disabled = false;
          submit.textContent = 'ส่งคำขอ';
        });
    });

    main.appendChild(form);
  }

  // สร้างช่องกรอก 1 ช่อง พร้อมป้ายชื่อและที่แสดงข้อความผิด คืน element ของช่องกรอก
  function field(form, name, labelText, control, optional) {
    var box = el('div', 'field');
    box.dataset.field = name;
    var label = el('label', '', labelText + (optional ? '' : ' *'));
    control.id = 'f-' + name;
    label.htmlFor = control.id;
    box.appendChild(label);
    box.appendChild(control);
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);
    return control;
  }

  function input(type, placeholder) {
    var node = document.createElement('input');
    node.type = type;
    node.placeholder = placeholder;
    return node;
  }

  function select(options) {
    var node = document.createElement('select');
    var empty = el('option', '', 'เลือกแผนก');
    empty.value = '';
    node.appendChild(empty);
    options.forEach(function (value) { node.appendChild(el('option', '', value)); });
    return node;
  }

  // แสดงข้อความผิดใต้แต่ละช่อง และล้างข้อความของช่องที่ถูกแล้ว
  function showFieldErrors(form, fields) {
    Array.prototype.forEach.call(form.querySelectorAll('[data-field]'), function (box) {
      var message = fields[box.dataset.field] || '';
      box.querySelector('.field-error').textContent = message;
      box.classList.toggle('invalid', Boolean(message));
    });
  }

  // แสดง QR เพิ่มเพื่อน OA เต็มจอ ให้คนใหม่สแกนจากมือถือแอดมิน ปิดแล้วเรียก onClose
  // รูป QR ดึงจากบริการ QR ทางการของ LINE ตาม Basic ID ของ OA
  function showFriendQr(onClose) {
    var basicId = String(CONFIG.OA_BASIC_ID || '').replace(/^@/, '');
    var overlay = el('div', 'qr-overlay');
    var box = el('div', 'qr-box');
    box.appendChild(el('h1', '', 'สแกนเพื่อเพิ่มเพื่อน'));
    box.appendChild(el('p', 'muted', 'ให้คนใหม่เปิดกล้อง LINE สแกน แล้วกดปุ่ม "ลงทะเบียน" ที่เมนูด้านล่างแชท'));
    var img = document.createElement('img');
    img.alt = 'QR เพิ่มเพื่อน LINE OA';
    img.src = 'https://qr-official.line.me/sid/L/' + encodeURIComponent(basicId) + '.png';
    box.appendChild(img);
    box.appendChild(el('p', 'qr-id', '@' + basicId));
    var close = el('button', 'primary', 'ปิด แล้วดูคำขอใหม่');
    close.addEventListener('click', function () {
      document.body.removeChild(overlay);
      onClose();
    });
    box.appendChild(close);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }

  // แอปใช้ง่าย 11: หน้า "จัดการ" ของแอดมิน = แท็บ ผู้ใช้ · คอม · User SAP (ปุ่มเมนู ?page=manage · mockup-v3 s-admin-pcs)
  var MANAGE_TABS = [['users', 'ผู้ใช้'], ['pc', 'คอม'], ['sap', 'User SAP']];

  function showManage(me, tab) {
    if (tab === 'pc' || tab === 'sap') return showDevices(me, tab);
    showUsers(me);
  }

  function manageTabs(me, current) {
    var card = el('section', 'card');
    card.appendChild(el('h1', '', 'จัดการ'));
    var bar = el('div', 'chips manage-tabs');
    MANAGE_TABS.forEach(function (t) {
      var chip = el('button', 'chip', t[1]);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(t[0] === current));
      chip.addEventListener('click', function () { if (t[0] !== current) showManage(me, t[0]); });
      bar.appendChild(chip);
    });
    card.appendChild(bar);
    return card;
  }

  // หน้าจัดการผู้ใช้ของแอดมิน (ตาม mockup Users.html) · แท็บ "ผู้ใช้" ของหน้าจัดการ
  function showUsers(me) {
    var main = screen('จัดการ');
    main.appendChild(el('p', 'muted', 'กำลังโหลดรายชื่อ…'));

    api('listUsers').then(function (res) {
      main.innerHTML = '';
      if (!res.ok) return showError(res.error.message);

      // ปุ่มด้านบน: QR เพิ่มเพื่อนสำหรับลงทะเบียนหน้างาน และโหลดรายการใหม่
      var tools = el('div', 'toolbar');
      var qrButton = el('button', 'primary small', 'QR เพิ่มเพื่อน');
      qrButton.addEventListener('click', function () { showFriendQr(function () { showUsers(me); }); });
      var reload = el('button', 'small', 'โหลดใหม่');
      reload.addEventListener('click', function () { showUsers(me); });
      main.appendChild(manageTabs(me, 'users'));
      tools.appendChild(qrButton);
      tools.appendChild(reload);
      main.appendChild(tools);

      // เตือนแผนกที่มีพนักงานหน้างานแต่ไม่มีหัวหน้ากะ งานของแผนกนั้นจะไม่มีหัวหน้ากะคนไหนเห็นในคิว
      (res.data.departmentsWithoutLead || []).forEach(function (dept) {
        main.appendChild(el('p', 'warning', '⚠️ แผนก ' + dept + ' ยังไม่มีหัวหน้ากะ งานที่คนแผนกนี้แจ้งจะไม่มีหัวหน้ากะคนไหนเห็น ให้อนุมัติหรือเปลี่ยนโรลให้มีหัวหน้ากะของแผนกนี้อย่างน้อย 1 คน'));
      });
      // ใบงาน 27 (แก้ 4 พ.ย. 2026): แผนกที่ไม่มีหัวหน้าแผนก งานที่กระทบของแผนกนั้นจะค้างรอประเมิน
      (res.data.departmentsWithoutHead || []).forEach(function (dept) {
        main.appendChild(el('p', 'warning', '⚠️ แผนก ' + dept + ' ยังไม่มีหัวหน้าแผนก งานที่กระทบของแผนกนี้จะค้าง "รอประเมิน" ให้ตั้งหัวหน้าแผนกของแผนกนี้อย่างน้อย 1 คน'));
      });
      // sap-helper 04: หัวหน้ากะและ จป ที่ยังไม่มีอีเมล (ลงทะเบียนก่อนกติกานี้) ใช้ระบบได้ แต่ Reported By ใน SAP อาจว่าง
      var noMail = res.data.usersWithoutEmail || [];
      if (noMail.length) {
        main.appendChild(el('p', 'warning', '⚠️ หัวหน้ากะและ จป ที่ยังไม่มีอีเมล ' + noMail.length + ' คน: '
          + noMail.map(function (u) { return u.name + ' (' + (ROLE_LABEL[u.role] || u.role) + ' แผนก' + u.department + ')'; }).join(', ')
          + ' · ใช้ระบบได้ตามปกติ แต่โปรแกรมเปิด Noti จะเว้นช่อง Requester E-mail ให้กรอกเองเมื่อผู้แจ้งก็ไม่มีอีเมล · ขออีเมลแล้วใส่ที่ชีต Users คอลัมน์ Email'));
      }
      var users = res.data.users;
      var pending = users.filter(function (u) { return u.status === 'PENDING'; });
      var approved = users.filter(function (u) { return u.status === 'APPROVED'; });

      // คำขอที่รออนุมัติ
      var pendingCard = el('section', 'card');
      var head = el('div', 'card-head');
      head.appendChild(el('h1', '', 'รออนุมัติ ' + pending.length + ' คน'));
      if (pending.length > 1) {
        var all = el('button', 'primary small', 'อนุมัติทั้งหมด');
        all.addEventListener('click', function () {
          act(all, 'approveUsers', { approvals: pending.map(function (u) { return { userId: u.userId }; }) });
        });
        head.appendChild(all);
      }
      pendingCard.appendChild(head);
      if (!pending.length) pendingCard.appendChild(el('p', 'muted', 'ไม่มีคำขอใหม่'));
      pending.forEach(function (u) {
        var item = el('div', 'person');
        var info = el('div', 'person-info');
        info.appendChild(el('strong', '', u.realName || u.lineName));
        info.appendChild(el('small', 'muted', 'ขอเป็น' + (ROLE_LABEL[u.requestedRole] || u.requestedRole)));
        if (u.canNoti) info.appendChild(badge('เปิด Noti ใน SAP ได้', 'info'));
        if (Core.emailRequired(u.requestedRole) && !u.hasEmail) info.appendChild(badge('ไม่มีอีเมล', 'warn'));
        // แอดมินแก้แผนกที่กรอกผิดได้ก่อนกดอนุมัติ
        info.appendChild(departmentSelect(u));
        item.appendChild(info);
        var actions = el('div', 'person-actions');
        var reject = el('button', 'small', 'ปฏิเสธ');
        reject.addEventListener('click', function () {
          if (window.confirm('ปฏิเสธคำขอของ ' + (u.realName || u.lineName) + '?')) act(reject, 'rejectUser', { userId: u.userId });
        });
        var approve = el('button', 'primary small', 'อนุมัติ');
        approve.addEventListener('click', function () { act(approve, 'approveUsers', { approvals: [{ userId: u.userId }] }); });
        actions.appendChild(reject);
        actions.appendChild(approve);
        item.appendChild(actions);
        pendingCard.appendChild(item);
      });
      main.appendChild(pendingCard);

      // ผู้ใช้ที่อนุมัติแล้ว เปลี่ยนโรล แผนก และระงับได้ (ตัวเองเปลี่ยนได้แค่แผนก)
      var allCard = el('section', 'card');
      allCard.appendChild(el('h1', '', 'ผู้ใช้ทั้งหมด ' + approved.length + ' คน'));
      approved.forEach(function (u) {
        var item = el('div', 'person person-manage');
        var info = el('div', 'person-info');
        var isSelf = u.userId === me.userId;
        info.appendChild(el('strong', '', (u.realName || u.lineName) + (isSelf ? ' (คุณ)' : '')));
        item.appendChild(info);
        var controls = el('div', 'person-controls');
        controls.appendChild(departmentSelect(u));
        item.appendChild(controls);
        if (isSelf) {
          controls.appendChild(el('span', 'badge ok', ROLE_LABEL[u.role] || u.role));
        } else {
          var roleSelect = document.createElement('select');
          roleSelect.className = 'role-select';
          Object.keys(ROLE_LABEL).forEach(function (role) {
            var option = el('option', '', ROLE_LABEL[role]);
            option.value = role;
            option.selected = role === u.role;
            roleSelect.appendChild(option);
          });
          roleSelect.addEventListener('change', function () {
            act(roleSelect, 'changeRole', { userId: u.userId, role: roleSelect.value });
          });
          controls.appendChild(roleSelect);
          var suspend = el('button', 'small', 'ระงับ');
          suspend.addEventListener('click', function () {
            var name = u.realName || u.lineName;
            if (window.confirm('ระงับ ' + name + '? คนนี้จะใช้ระบบไม่ได้ ประวัติงานเก่ายังอยู่ และเปิดใช้อีกครั้งได้')) {
              act(suspend, 'suspendUser', { userId: u.userId });
            }
          });
          controls.appendChild(suspend);
        }
        allCard.appendChild(item);
      });
      allCard.appendChild(el('p', 'muted', 'เปลี่ยนโรลแล้ว เมนูในแชทของคนนั้นเปลี่ยนตามทันที · เปลี่ยนแผนกแล้ว งานที่แจ้งไปแล้วอยู่แผนกเดิม'));
      main.appendChild(allCard);

      // ผู้ใช้ที่ระงับ (เช่น ลาออก) ซ่อนไว้ กดเปิดดูได้ และเปิดใช้อีกครั้งได้
      var disabled = users.filter(function (u) { return u.status === 'DISABLED'; });
      if (disabled.length) {
        var box = el('details', 'card');
        box.appendChild(el('summary', 'card-title', 'ผู้ใช้ที่ระงับ ' + disabled.length + ' คน'));
        disabled.forEach(function (u) {
          var item = el('div', 'person');
          var info = el('div', 'person-info');
          info.appendChild(el('strong', '', u.realName || u.lineName));
          info.appendChild(el('small', 'muted', [u.department, ROLE_LABEL[u.role] || u.role].filter(Boolean).join(' · ')));
          item.appendChild(info);
          var back = el('button', 'small', 'เปิดใช้อีกครั้ง');
          back.addEventListener('click', function () { act(back, 'reactivateUser', { userId: u.userId }); });
          item.appendChild(back);
          box.appendChild(item);
        });
        main.appendChild(box);
      }

      // ช่องเลือกแผนกของผู้ใช้ 1 คน เปลี่ยนแล้วบันทึกทันที (แผนกที่ปิดใช้ไปแล้วยังแสดงเป็นค่าปัจจุบัน)
      function departmentSelect(u) {
        var node = document.createElement('select');
        node.className = 'role-select';
        node.setAttribute('aria-label', 'แผนกของ ' + (u.realName || u.lineName));
        var names = res.data.departments || [];
        if (u.department && names.indexOf(u.department) === -1) names = [u.department].concat(names);
        names.forEach(function (name) {
          var option = el('option', '', 'แผนก' + name);
          option.value = name;
          option.selected = name === u.department;
          node.appendChild(option);
        });
        node.addEventListener('change', function () {
          act(node, 'changeDepartment', { userId: u.userId, department: node.value });
        });
        return node;
      }
    }).catch(function () {
      showError('โหลดรายชื่อไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
    });

    // ส่งคำสั่ง 1 คำสั่ง ระหว่างรอปิดปุ่มไว้ เสร็จแล้วโหลดหน้าใหม่ ผิดพลาดก็บอก
    function act(control, action, payload) {
      control.disabled = true;
      api(action, payload)
        .then(function (res) {
          if (!res.ok) window.alert(res.error.message);
          // sap-helper 04: อนุมัติหรือเปลี่ยนโรลเป็นหัวหน้ากะ/จป ให้คนที่ไม่มีอีเมล ทำได้แต่บอกแอดมิน
          else if (res.data && res.data.warning) window.alert('⚠️ ' + res.data.warning);
          showUsers(me);
        })
        .catch(function () {
          window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
          control.disabled = false;
        });
    }
  }

  // ---------- ผูกคอม (sap-helper 12) ----------

  // หน้ายืนยันผูกคอม: แอดมินสแกน QR บนหน้าต่างโปรแกรม "เปิด Noti" ที่คอมกลาง (ลิงก์ ?page=pair-pc&code=)
  function showPairPc(me, code) {
    var main = screen('ผูกคอม');
    main.appendChild(el('p', 'muted', 'กำลังโหลด…'));
    api('pcPairInfo', { code: code })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        var info = res.data;
        main.innerHTML = '';
        var card = el('section', 'card');
        main.appendChild(card);
        if (info.state === 'EXPIRED') {
          card.appendChild(el('h1', '', 'QR หมดอายุแล้ว'));
          card.appendChild(el('p', 'muted', 'QR ผูกคอมใช้ได้ 10 นาที ให้กด "ขอ QR ใหม่" ที่หน้าต่างโปรแกรมบนคอม แล้วสแกนอีกครั้ง'));
          return;
        }
        if (info.state === 'USED') {
          card.appendChild(el('h1', '', 'QR นี้ใช้ผูกคอมไปแล้ว'));
          card.appendChild(el('p', 'muted', 'ดูได้ที่หน้าคอมที่ผูก ถ้าคอมยังไม่ได้ผูก ให้กด "ขอ QR ใหม่" ที่หน้าต่างโปรแกรม'));
          card.appendChild(devicesButton());
          return;
        }
        card.appendChild(el('h1', '', 'ผูกคอมเครื่องนี้กับระบบ?'));
        card.appendChild(row('ชื่อคอม', el('strong', '', info.pcName)));
        card.appendChild(row('บัญชี Windows', el('strong', '', info.winUser)));
        card.appendChild(row('รุ่นโปรแกรม', el('strong', '', info.version || '-')));
        if (info.replaces) {
          card.appendChild(el('p', 'warning', '⚠️ คอมนี้บัญชีนี้เคยผูกไว้แล้ว ผูกใหม่แล้วกุญแจเดิมจะใช้ไม่ได้ (ใช้ตอนติดตั้งใหม่หรือกุญแจหาย)'));
        }
        card.appendChild(el('p', 'notice', 'ตรวจว่าชื่อคอมและบัญชี Windows ตรงกับที่หน้าต่างโปรแกรมบนคอมแสดง · หลังผูก คอมนี้ (เฉพาะบัญชี Windows นี้) ดึงรายการงานได้ · ปิดใช้ได้ทุกเมื่อในหน้าคอมที่ผูก'));
        // ชื่อเรียกคอมให้จำง่าย (เจ้าของขอ 19 พ.ย. 2026) ไม่บังคับ แก้ทีหลังได้ในหน้าคอมที่ผูก
        var labelInput = field(card, 'label', 'ชื่อเรียกคอม (ไม่บังคับ)', input('text', 'เช่น คอมกลางห้องผลิต'), true);
        labelInput.maxLength = DEVICE_LABEL_MAX;
        labelInput.value = info.label || '';
        var confirm = el('button', 'primary', 'ผูกคอม');
        var cancel = el('button', '', 'ไม่ใช่ ไม่ผูก');
        confirm.addEventListener('click', function () {
          confirm.disabled = true;
          cancel.disabled = true;
          api('confirmPcPair', { code: code, label: labelInput.value })
            .then(function (done) {
              if (!done.ok) return showError(done.error.message);
              showPairPcDone(done.data);
            })
            .catch(function () {
              window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
              confirm.disabled = false;
              cancel.disabled = false;
            });
        });
        cancel.addEventListener('click', function () {
          showStatus(me, 'ไม่ได้ผูกคอม · QR นี้หมดอายุเองใน 10 นาที');
        });
        card.appendChild(confirm);
        card.appendChild(cancel);
      })
      .catch(function () { showError('โหลดข้อมูล QR ไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });

    function showPairPcDone(data) {
      var doneMain = screen('ผูกคอม');
      var card = el('section', 'card done');
      card.appendChild(el('div', 'done-mark', '✓'));
      card.appendChild(el('h1', '', 'ผูกคอมแล้ว'));
      if (data.label) {
        var labelLine = el('p');
        labelLine.appendChild(el('strong', '', data.label));
        card.appendChild(labelLine);
      }
      card.appendChild(el('p', '', data.pcName + ' · บัญชี ' + data.winUser));
      card.appendChild(el('p', 'muted', 'หน้าต่างโปรแกรมบนคอมจะเปลี่ยนเองภายในไม่กี่วินาที'));
      card.appendChild(devicesButton());
      doneMain.appendChild(card);
    }

    function devicesButton() {
      var button = el('button', '', 'ดูคอมที่ผูก');
      button.addEventListener('click', function () { showDevices(me); });
      return button;
    }
  }

  // ---------- ผูก User SAP (sap-helper 13) ----------

  // หน้ายืนยันผูก User SAP: หัวหน้ากะ จป หรือแอดมินสแกน QR บนหน้าต่างโปรแกรม (ลิงก์ ?page=pair-sap&code=)
  function showPairSap(me, code) {
    var main = screen('ผูก User SAP');
    main.appendChild(el('p', 'muted', 'กำลังโหลด…'));
    api('sapPairInfo', { code: code })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        var info = res.data;
        main.innerHTML = '';
        var card = el('section', 'card');
        main.appendChild(card);
        if (info.state === 'EXPIRED') {
          card.appendChild(el('h1', '', 'QR หมดอายุแล้ว'));
          card.appendChild(el('p', 'muted', 'QR ผูก User SAP ใช้ได้ 10 นาที ให้กด "ขอ QR ใหม่" ที่หน้าต่างโปรแกรมบนคอม แล้วสแกนอีกครั้ง'));
          return;
        }
        if (info.state === 'MINE') {
          card.appendChild(el('h1', '', 'User SAP นี้ผูกกับคุณแล้ว'));
          card.appendChild(el('p', '', 'User SAP ' + info.sapUser + ' · ' + info.myName));
          card.appendChild(el('p', 'muted', 'หน้าต่างโปรแกรมบนคอมจะขึ้นชื่อคุณเองภายในไม่กี่วินาที'));
          return;
        }
        if (info.state === 'TAKEN') {
          card.appendChild(el('h1', '', 'User SAP นี้ผูกกับคนอื่นแล้ว'));
          card.appendChild(el('p', '', 'User SAP ' + info.sapUser + ' ผูกกับ ' + info.ownerName));
          card.appendChild(el('p', 'muted', 'ถ้าผูกผิดคน ให้แอดมินยกเลิกการผูกในหน้าคอมที่ผูกก่อน แล้วสแกนใหม่'));
          return;
        }
        if (info.state === 'USED') {
          card.appendChild(el('h1', '', 'QR นี้ใช้ไปแล้ว'));
          card.appendChild(el('p', 'muted', 'ให้กด "ขอ QR ใหม่" ที่หน้าต่างโปรแกรมบนคอม แล้วสแกนอีกครั้ง'));
          return;
        }
        if (info.state === 'PC_DISABLED') {
          card.appendChild(el('h1', '', 'คอมนี้ถูกปิดใช้แล้ว'));
          card.appendChild(el('p', 'muted', 'คอม ' + info.pcName + ' ใช้กับระบบไม่ได้แล้ว ให้แอดมินผูกคอมนี้ใหม่ก่อน'));
          return;
        }
        card.appendChild(el('h1', '', 'ผูก User SAP ' + info.sapUser + ' กับคุณ ' + info.myName + ' ใช่ไหม?'));
        card.appendChild(row('User SAP', el('strong', '', info.sapUser)));
        card.appendChild(row('ผูกกับ', el('strong', '', info.myName)));
        card.appendChild(row('คอม', el('span', '', info.pcName + ' · บัญชี Windows ' + info.winUser)));
        card.appendChild(el('p', 'notice', 'กดผูกเฉพาะเมื่อ User SAP นี้เป็นของคุณ · หลังผูก แค่ล็อกอิน SAP ด้วย User นี้ที่คอมไหนก็ได้ที่ผูกแล้ว โปรแกรมจะรู้ว่าเป็นคุณ และใช้สิทธิ์ของคุณในระบบแจ้งซ่อม'));
        var yes = el('button', 'primary', 'ใช่ ผูกกับฉัน');
        var cancel = el('button', '', 'ไม่ใช่ ไม่ผูก');
        yes.addEventListener('click', function () {
          yes.disabled = true;
          cancel.disabled = true;
          api('confirmSapPair', { code: code })
            .then(function (done) {
              if (!done.ok) return showError(done.error.message);
              var doneMain = screen('ผูก User SAP');
              var doneCard = el('section', 'card done');
              doneCard.appendChild(el('div', 'done-mark', '✓'));
              doneCard.appendChild(el('h1', '', 'ผูก User SAP แล้ว'));
              doneCard.appendChild(el('p', '', 'User SAP ' + done.data.sapUser + ' · ' + done.data.name));
              doneCard.appendChild(el('p', 'muted', 'หน้าต่างโปรแกรมบนคอมจะขึ้นชื่อคุณเองภายในไม่กี่วินาที'));
              doneMain.appendChild(doneCard);
            })
            .catch(function () {
              window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
              yes.disabled = false;
              cancel.disabled = false;
            });
        });
        cancel.addEventListener('click', function () {
          showStatus(me, 'ไม่ได้ผูก User SAP · QR นี้หมดอายุเองใน 10 นาที');
        });
        card.appendChild(yes);
        card.appendChild(cancel);
      })
      .catch(function () { showError('โหลดข้อมูล QR ไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  // ชื่อเรียกคอมยาวได้ไม่เกิน (ตรงกับที่ระบบตรวจใน gas/api.js)
  var DEVICE_LABEL_MAX = 40;

  // หัวรายการคอม: ชื่อเรียกที่แอดมินตั้ง ถ้าไม่มีใช้ชื่อคอม · บัญชี Windows
  function deviceTitle(d) {
    return d.label || d.pcName + ' · ' + d.winUser;
  }

  // แท็บ "คอม" ของหน้าจัดการ (แอดมิน): ชื่อคอม · บัญชี Windows · รุ่น · ใช้ล่าสุด · ปิดใช้ได้ทันที
  // แท็บ "User SAP" (sap-helper 13): ยกเลิกการผูกได้ (ผูกผิดคน) · ทั้งสองแท็บใช้ listDevices ตัวเดียวกัน
  function showDevices(me, tab) {
    tab = tab === 'sap' ? 'sap' : 'pc';
    var main = screen('จัดการ');
    main.appendChild(el('p', 'muted', tab === 'sap' ? 'กำลังโหลดรายการ User SAP…' : 'กำลังโหลดรายการคอม…'));
    api('listDevices').then(function (res) {
      main.innerHTML = '';
      if (!res.ok) return showError(res.error.message);
      main.appendChild(manageTabs(me, tab));
      var tools = el('div', 'toolbar');
      var reload = el('button', 'small', 'โหลดใหม่');
      reload.addEventListener('click', function () { showDevices(me, tab); });
      tools.appendChild(reload);
      main.appendChild(tools);
      if (tab === 'sap') {
        main.appendChild(sapUsersCard(res.data.sapUsers || []));
        return;
      }
      var devices = res.data.devices;
      var active = devices.filter(function (d) { return !d.disabled; });

      var card = el('section', 'card');
      card.appendChild(el('h1', '', 'คอมที่ใช้อยู่ ' + active.length + ' เครื่อง'));
      card.appendChild(el('p', 'notice', 'ผูกคอมใหม่: เปิดโปรแกรม "เปิด Noti" บนคอมนั้นด้วยบัญชี Windows ของคนที่จะใช้ แล้วสแกน QR ที่ขึ้นด้วยกล้องมือถือหรือกล้องใน LINE'));
      if (!devices.length) card.appendChild(el('p', 'muted', 'ยังไม่มีคอมที่ผูก'));
      devices.forEach(function (d) {
        var item = el('div', 'person');
        var info = el('div', 'person-info');
        info.appendChild(el('strong', '', deviceTitle(d)));
        if (d.label) info.appendChild(el('small', 'muted', d.deviceId + ' · ' + d.pcName + ' · ' + d.winUser));
        var used = d.lastUsedAt ? 'ใช้ล่าสุด ' + shortTime(d.lastUsedAt) : 'ยังไม่เคยใช้';
        info.appendChild(el('small', 'muted', used + (d.lastSapUser ? ' · ' + d.lastSapUser : '') + ' · รุ่น ' + (d.lastVersion || '-')));
        if (d.disabled) {
          info.appendChild(el('small', 'muted', 'ปิดใช้ ' + shortTime(d.disabledAt) + (d.disabledBy ? ' โดย ' + d.disabledBy : '')));
        } else {
          info.appendChild(el('small', 'muted', 'ผูก ' + shortTime(d.pairedAt) + (d.pairedBy ? ' โดย ' + d.pairedBy : '')));
        }
        item.appendChild(info);
        var actions = el('div', 'person-actions');
        if (d.disabled) {
          actions.appendChild(badge('ปิดใช้แล้ว', 'err'));
        } else {
          var rename = el('button', 'small', d.label ? 'แก้ชื่อ' : 'ตั้งชื่อ');
          rename.addEventListener('click', function () {
            var label = window.prompt('ชื่อเรียกคอม ' + d.pcName + ' · ' + d.winUser + ' (ไม่เกิน ' + DEVICE_LABEL_MAX + ' ตัวอักษร · เว้นว่าง = ไม่มีชื่อ)', d.label);
            if (label === null) return;
            rename.disabled = true;
            api('renameDevice', { deviceId: d.deviceId, label: label })
              .then(function (r) {
                if (!r.ok) window.alert(r.error.details && r.error.details.fields ? r.error.details.fields.label : r.error.message);
                showDevices(me);
              })
              .catch(function () {
                window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
                rename.disabled = false;
              });
          });
          actions.appendChild(rename);
          var off = el('button', 'small', 'ปิดใช้');
          off.addEventListener('click', function () {
            if (!window.confirm('ปิดใช้ ' + deviceTitle(d) + '?\nโปรแกรมบนคอมนี้จะใช้ไม่ได้ทันที ต้องผูกใหม่ถึงจะใช้ได้อีก')) return;
            off.disabled = true;
            api('disableDevice', { deviceId: d.deviceId })
              .then(function (r) {
                if (!r.ok) window.alert(r.error.message);
                showDevices(me);
              })
              .catch(function () {
                window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
                off.disabled = false;
              });
          });
          actions.appendChild(off);
        }
        item.appendChild(actions);
        card.appendChild(item);
      });
      main.appendChild(card);
    }).catch(function () {
      showError((tab === 'sap' ? 'โหลดรายการ User SAP ไม่สำเร็จ' : 'โหลดรายการคอมไม่สำเร็จ') + ' ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
    });

    function sapUsersCard(sapUsers) {
      var active = sapUsers.filter(function (u) { return !u.revoked; });
      var card = el('section', 'card');
      card.appendChild(el('h1', '', 'User SAP ที่ผูก ' + active.length + ' คน'));
      card.appendChild(el('p', 'notice', 'ผูก User SAP: ล็อกอิน SAP ที่คอมที่ผูกแล้ว โปรแกรมขึ้น QR ให้เจ้าของ User (หัวหน้ากะ จป แอดมิน) สแกน · ผูกผิดคน: กดยกเลิก แล้วให้คนที่ถูกต้องสแกนใหม่'));
      if (!sapUsers.length) card.appendChild(el('p', 'muted', 'ยังไม่มี User SAP ที่ผูก'));
      sapUsers.forEach(function (u) {
        var item = el('div', 'person');
        var info = el('div', 'person-info');
        info.appendChild(el('strong', '', u.sapUser + ' · ' + u.name));
        info.appendChild(el('small', 'muted', [u.department, ROLE_LABEL[u.role] || u.role].filter(Boolean).join(' · ') +
          ' · ผูก ' + shortTime(u.pairedAt) + (u.deviceId ? ' ที่ ' + (u.deviceLabel || u.deviceId) : '')));
        if (u.revoked) info.appendChild(el('small', 'muted', 'ยกเลิก ' + shortTime(u.revokedAt) + (u.revokedBy ? ' โดย ' + u.revokedBy : '')));
        else if (!u.canUse) info.appendChild(el('small', 'warning', '⚠️ คนนี้ใช้โปรแกรมไม่ได้แล้ว (ไม่ใช่หัวหน้ากะ จป แอดมิน หรือถูกระงับ)'));
        item.appendChild(info);
        var actions = el('div', 'person-actions');
        if (u.revoked) {
          actions.appendChild(badge('ยกเลิกแล้ว', 'off'));
        } else {
          var off = el('button', 'small', 'ยกเลิกการผูก');
          off.addEventListener('click', function () {
            if (!window.confirm('ยกเลิกการผูก User SAP ' + u.sapUser + ' กับ ' + u.name + '?\nครั้งถัดไปที่ User นี้ล็อกอิน SAP โปรแกรมจะขึ้น QR ให้ผูกใหม่')) return;
            off.disabled = true;
            api('revokeSapUser', { sapUser: u.sapUser })
              .then(function (r) {
                if (!r.ok) window.alert(r.error.message);
                showDevices(me, 'sap');
              })
              .catch(function () {
                window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่');
                off.disabled = false;
              });
          });
          actions.appendChild(off);
        }
        item.appendChild(actions);
        card.appendChild(item);
      });
      return card;
    }
  }

  // ---------- เลือกหน้า ----------

  // เลือกหน้าจากสถานะผู้ใช้และพารามิเตอร์ ?page=
  // ---------- แจ้งงาน 4 ขั้น (ใบงาน 06 · docs/design/UI.md หัวข้อ "แจ้งงาน") ----------

  // ช่องของแต่ละขั้น ใช้เลือกข้อความผิดจาก Core.validateJob มาแสดงเฉพาะขั้นที่อยู่
  var STEP_FIELDS = { 1: ['photos'], 2: ['asset', 'symptom'], 3: ['area', 'locationDetail'], 4: ['impacts', 'detail', 'notiNo', 'sapShortText', 'leakType'] };
  // ใบงาน 31: เลือกตำแหน่งก่อนเครื่อง
  var SAP_STEP_FIELDS = { 1: ['photos'], 2: ['area', 'locationDetail'], 3: ['asset', 'symptom'], 4: ['impacts', 'detail', 'notiNo', 'sapShortText', 'leakType'] };
  var MIC_HINT = 'กดไมค์บนแป้นพิมพ์เพื่อพูดแทนพิมพ์ได้';

  // ไม่จำแบบร่างข้ามการเปิดแอป (เจ้าของตัดสิน 4 พ.ย. 2026: แบบร่างเก่าโผล่มาตอนแจ้งงานใหม่ทำให้สับสน)
  // ข้อมูลที่กรอกอยู่ในหน้าจนกว่าจะปิดแอปหรือออกจากหน้าแจ้งงาน · ลบแบบร่างที่หน้าแอปรุ่นก่อนเก็บไว้ในมือถือทิ้ง
  function clearDraft(me) {
    try { localStorage.removeItem('btgpd-draft-' + me.userId); } catch (e) { /* ไม่มีอะไรต้องทำ */ }
  }

  // รหัสแบบร่าง ส่งไปกับงาน กดส่งซ้ำตอนเน็ตหลุดแล้ว backend คืนงานเดิม ไม่เกิดงานซ้ำ
  function newRequestId() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  // ย่อรูปในเครื่องก่อนส่ง ด้านยาวไม่เกิน Core.PHOTO_MAX_SIDE แล้วแปลงเป็น JPEG
  function resizePhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, Core.PHOTO_MAX_SIDE / Math.max(img.width, img.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', Core.PHOTO_QUALITY));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('อ่านรูปไม่ได้')); };
      img.src = url;
    });
  }

  function loading(subtitle) {
    var main = screen(subtitle);
    var card = el('section', 'card');
    card.appendChild(el('p', 'muted', 'กำลังโหลด…'));
    main.appendChild(card);
  }

  // กลุ่มช่องที่ไม่ใช่ช่องพิมพ์ช่องเดียว (รูป ปุ่มตัวเลือก) คืนกล่องสำหรับใส่ของข้างใน
  function group(form, name, labelText) {
    var box = el('div', 'field');
    box.dataset.field = name;
    box.appendChild(el('span', 'field-label', labelText));
    var body = el('div', 'field-body');
    box.appendChild(body);
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);
    return body;
  }

  // ช่องพิมพ์ที่ผูกกับค่าใน state พร้อมคำแนะนำไมค์ใต้ช่อง persist คือบันทึกแบบร่าง (หน้าแก้งานส่งฟังก์ชันว่าง)
  function textField(form, persist, state, key, name, labelText, placeholder, onChange) {
    var control = field(form, name, labelText, input('text', placeholder));
    control.value = state[key] || '';
    control.addEventListener('input', function () {
      state[key] = control.value;
      persist();
      if (onChange) onChange();
    });
    control.parentNode.insertBefore(el('small', 'hint', MIC_HINT), control.nextSibling);
    return control;
  }

  // ช่องพิมพ์หลายบรรทัด พร้อมคำแนะนำไมค์ onInput ได้ข้อความทุกครั้งที่พิมพ์
  function textArea(form, name, labelText, placeholder, value, onInput) {
    var box = el('div', 'field');
    box.dataset.field = name;
    var area = el('textarea');
    area.id = 'f-' + name;
    area.rows = 3;
    area.placeholder = placeholder;
    area.value = value || '';
    area.addEventListener('input', function () { onInput(area.value); });
    var label = el('label', '', labelText);
    label.htmlFor = area.id;
    box.appendChild(label);
    box.appendChild(area);
    box.appendChild(el('small', 'hint', MIC_HINT));
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);
    return area;
  }

  // รายการคำแนะนำใต้ช่องพิมพ์ กรองตามที่พิมพ์ (ไม่ใช้ datalist เพราะบนมือถือแสดงไม่เหมือนกัน)
  function suggestions(control, items, onPick) {
    var list = el('div', 'suggest');
    control.parentNode.insertBefore(list, control.nextSibling);
    function update() {
      var typed = control.value.trim().toLowerCase();
      list.innerHTML = '';
      items
        .filter(function (item) {
          var text = item.text.toLowerCase();
          return text !== typed && text.indexOf(typed) >= 0;
        })
        .slice(0, 5)
        .forEach(function (item) {
          var pick = el('button', 'suggest-item', item.text);
          pick.type = 'button';
          pick.addEventListener('click', function () {
            control.value = item.text;
            control.dispatchEvent(new Event('input'));
          });
          list.appendChild(pick);
        });
    }
    control.addEventListener('input', update);
    update();
  }

  // ปุ่มตัวเลือกแบบชิป ต่อท้ายด้วย "อื่น ๆ" (รหัส Core.OTHER)
  function chips(body, items, selected, onPick) {
    var row = el('div', 'chips');
    items.concat([{ code: Core.OTHER, text: 'อื่น ๆ' }]).forEach(function (item) {
      var chip = el('button', 'chip', item.text);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(item.code === selected));
      chip.addEventListener('click', function () { onPick(item.code); });
      row.appendChild(chip);
    });
    body.appendChild(row);
  }

  // ---------- ตำแหน่งและเครื่องจักร SAP (ใบงาน 31) ----------

  // รายการแบบกะทัดรัดจาก backend → { locations: [{ code, name }], equipment: [{ id, name, location, localName }] }
  function readCatalog(raw) {
    if (!raw || !raw.locations || !raw.locations.length) return null;
    return {
      locations: raw.locations.map(function (l) { return { code: l[0], name: l[1] }; }),
      equipment: raw.equipment.map(function (e) { return { id: e[0], name: e[1], location: e[2], localName: e[3] || '' }; }),
    };
  }

  function locationName(cat, code) {
    var found = cat.locations.filter(function (l) { return l.code === code; })[0];
    return found ? found.name : code;
  }

  // ชื่อสั้นในรายการไล่ชั้น: ตัดชื่อตำแหน่งแม่ที่ซ้ำข้างหน้า เช่น "อาคารผลิตชั้น 2 โซนอัดเม็ด 1,2" ใต้ "อาคารผลิตชั้น 2" → "โซนอัดเม็ด 1,2"
  function locationShort(cat, code) {
    var name = locationName(cat, code);
    var parent = Core.locationParentIn(cat.locations, code);
    if (!parent) return name;
    var parentName = locationName(cat, parent);
    var cuts = [parentName, parentName.replace(/^พื้นที่/, '')];
    for (var i = 0; i < cuts.length; i++) {
      if (cuts[i] && name.indexOf(cuts[i]) === 0 && name.length > cuts[i].length) return name.slice(cuts[i].length).trim();
    }
    return name;
  }

  // เลือกตำแหน่ง: ที่แผนกแจ้งบ่อย · ค้นหา · ไล่ทีละชั้น (พื้นที่ › ชั้น › โซน/ห้อง)
  // state.areaCode = ตำแหน่งที่เลือก · state.browse = ชั้นที่กำลังดู · opts.frequent = รหัสที่แจ้งบ่อย · opts.onChange หลังเลือก
  // opts.oldAreaName = ชื่อพื้นที่แบบเดิมของงานก่อนมีตำแหน่ง SAP (หน้าแก้งาน) แสดงแทนรหัส
  function locationPicker(body, cat, state, opts) {
    var chosen = el('div', 'pick-chosen');
    var frequent = el('div', 'chips');
    var search = input('text', 'ค้นหา เช่น บรรจุ บอยเลอร์ ไซโล');
    var list = el('div', 'pick-list');
    var counts = {};
    cat.equipment.forEach(function (e) { var top = e.location.split('-').slice(0, 2).join('-'); counts[top] = (counts[top] || 0) + 1; });
    body.appendChild(chosen);
    if ((opts.frequent || []).length) {
      body.appendChild(el('small', 'muted', 'ที่แผนกคุณแจ้งบ่อย'));
      body.appendChild(frequent);
    }
    body.appendChild(search);
    body.appendChild(list);
    search.addEventListener('input', drawList);

    function choose(code) {
      state.areaCode = code;
      state.areaOther = '';
      state.browse = Core.locationChildren(cat.locations, code).length ? code : Core.locationParentIn(cat.locations, code);
      search.value = '';
      if (opts.onChange) opts.onChange();
      draw();
    }

    function pickRow(code, text, extra) {
      var row = el('button', 'pick-row');
      row.type = 'button';
      row.setAttribute('aria-pressed', String(code === state.areaCode));
      row.appendChild(el('span', '', text));
      if (extra) row.appendChild(el('small', 'muted', extra));
      row.addEventListener('click', function () { choose(code); });
      return row;
    }

    function drawList() {
      list.innerHTML = '';
      var typed = search.value.trim().toLowerCase();
      if (typed) {
        var hits = cat.locations.filter(function (l) {
          return !/-XXX$/.test(l.code) && (l.name.toLowerCase().indexOf(typed) >= 0 || l.code.toLowerCase().indexOf(typed) >= 0);
        }).slice(0, 8);
        hits.forEach(function (l) { list.appendChild(pickRow(l.code, l.name)); });
        if (!hits.length) list.appendChild(el('small', 'muted', 'ไม่เจอ ลองคำอื่น'));
        return;
      }
      var crumb = el('div', 'crumb');
      var path = [];
      for (var c = state.browse; c; c = Core.locationParentIn(cat.locations, c)) path.unshift(c);
      [''].concat(path).forEach(function (code, i) {
        if (i) crumb.appendChild(document.createTextNode(' › '));
        var link = el('button', 'link', code ? locationShort(cat, code) : 'ทั้งโรงงาน');
        link.type = 'button';
        link.addEventListener('click', function () { state.browse = code; drawList(); });
        crumb.appendChild(link);
      });
      list.appendChild(crumb);
      var kids = Core.locationChildren(cat.locations, state.browse || '');
      if (!state.browse) kids.sort(function (a, b) { return (counts[b.code] || 0) - (counts[a.code] || 0); });
      kids.forEach(function (l) {
        var n = Core.locationChildren(cat.locations, l.code).length;
        list.appendChild(pickRow(l.code, locationShort(cat, l.code), n ? n + ' ที่ย่อย ›' : ''));
      });
    }

    function draw() {
      chosen.innerHTML = '';
      var isSap = cat.locations.some(function (l) { return l.code === state.areaCode; });
      if (state.areaCode && !isSap) {
        chosen.appendChild(el('p', 'notice', 'พื้นที่เดิม: ' + (opts.oldAreaName || state.areaCode) + ' · เลือกตำแหน่งใหม่ได้ ไม่เลือกก็ใช้พื้นที่เดิม'));
      } else if (state.areaCode) {
        chosen.appendChild(el('p', 'notice', 'เลือกแล้ว: ' + locationName(cat, state.areaCode)));
        if (Core.locationChildren(cat.locations, state.areaCode).length) {
          chosen.appendChild(el('small', 'muted', 'เลือกให้ละเอียดขึ้นได้ หรือกดถัดไปถ้าไม่แน่ใจโซน'));
        }
      }
      frequent.innerHTML = '';
      (opts.frequent || []).forEach(function (code) {
        var chip = el('button', 'chip', locationName(cat, code));
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(code === state.areaCode));
        chip.addEventListener('click', function () { choose(code); });
        frequent.appendChild(chip);
      });
      drawList();
    }
    draw();
  }

  // เลือกเครื่องในตำแหน่งที่เลือก (รวมตำแหน่งย่อย) · ค้นหาในที่นี้ก่อน ไม่เจอค้นทั้งโรงงาน
  // state.equipmentId = รหัสเครื่อง / Core.NOT_MACHINE / '' · state.assetTyping = พิมพ์เอง · state.asset = ชื่อที่แสดงหรือที่พิมพ์
  // opts.onChange หลังเปลี่ยน · opts.typing = มีช่องพิมพ์เอง (หน้าแจ้งงาน) ไม่มี = หัวหน้ากะเลือกเครื่องตอนเปิด Noti
  function equipmentPicker(body, cat, state, opts) {
    var here = Core.equipmentAt(cat.equipment, state.areaCode);
    body.appendChild(el('small', 'muted', here.length
      ? 'ระบบแนะนำเครื่องในที่นี้ ' + here.length + ' เครื่อง แตะเลือก หรือพิมพ์ค้นหา'
      : 'ที่นี้ไม่มีเครื่องในรายการ SAP พิมพ์ค้นหา หรือเลือกด้านล่าง'));
    var search = input('text', 'ค้นหา เช่น อัดเม็ด สกรู ปั๊ม');
    var list = el('div', 'pick-list');
    var modes = el('div', 'chips');
    var typedBox = el('div', 'field-body');
    body.appendChild(search);
    body.appendChild(list);
    body.appendChild(modes);
    body.appendChild(typedBox);
    search.addEventListener('input', drawList);

    function set(id, typing) {
      state.equipmentId = id;
      state.assetTyping = Boolean(typing);
      var machine = cat.equipment.filter(function (e) { return e.id === id; })[0];
      if (machine) state.asset = Core.equipmentLabel(machine);
      else if (!typing && id !== Core.NOT_MACHINE) state.asset = '';
      if (opts.onChange) opts.onChange();
      draw();
    }

    function match(e, typed) {
      return (Core.equipmentLabel(e) + ' ' + e.name + ' ' + e.id).toLowerCase().indexOf(typed) >= 0;
    }

    function drawList() {
      list.innerHTML = '';
      var typed = search.value.trim().toLowerCase();
      var pool = here.filter(function (e) { return !typed || match(e, typed); });
      var elsewhere = false;
      if (typed && !pool.length) {
        pool = cat.equipment.filter(function (e) { return match(e, typed); });
        elsewhere = true;
      }
      var chosen = cat.equipment.filter(function (e) { return e.id === state.equipmentId; })[0];
      if (chosen && pool.indexOf(chosen) < 0 && !typed) pool = [chosen].concat(pool);
      // ชื่อซ้ำกันในรายการ (เช่น Cooler 3 สองเครื่องในโซนเดียวกัน) แสดงเลขเครื่องให้แยกออก
      var seen = {};
      pool.forEach(function (e) { var k = Core.equipmentLabel(e); seen[k] = (seen[k] || 0) + 1; });
      pool.slice(0, 7).forEach(function (e) {
        var row = el('button', 'pick-row stack');
        row.type = 'button';
        row.setAttribute('aria-pressed', String(e.id === state.equipmentId));
        row.appendChild(el('span', '', Core.equipmentLabel(e)));
        var sub = [e.localName ? 'SAP: ' + e.name : '', seen[Core.equipmentLabel(e)] > 1 ? 'เลขเครื่อง ' + e.id : '',
          elsewhere || e.location.indexOf(state.areaCode) !== 0 ? locationName(cat, e.location) : '']
          .filter(Boolean).join(' · ');
        if (sub) row.appendChild(el('small', 'muted', sub));
        row.addEventListener('click', function () { set(e.id); });
        list.appendChild(row);
      });
      if (pool.length > 7) list.appendChild(el('small', 'muted', 'มีอีก ' + (pool.length - 7) + ' เครื่อง พิมพ์ค้นหาให้แคบลง'));
      if (typed && !pool.length) list.appendChild(el('small', 'muted', opts.typing ? 'ไม่เจอ ลองคำอื่น หรือกด "ไม่เจอ พิมพ์เอง"' : 'ไม่เจอ ลองคำอื่น'));
    }

    function modeChip(label, pressed, onClick) {
      var chip = el('button', 'chip', label);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(pressed));
      chip.addEventListener('click', onClick);
      modes.appendChild(chip);
    }

    function draw() {
      modes.innerHTML = '';
      typedBox.innerHTML = '';
      var notMachine = state.equipmentId === Core.NOT_MACHINE;
      modeChip('ไม่ใช่เครื่อง (อาคาร/สถานที่)', notMachine, function () { set(Core.NOT_MACHINE, opts.typing); });
      if (opts.typing) {
        modeChip('ไม่เจอ พิมพ์เอง', !state.equipmentId && state.assetTyping, function () { set('', true); });
        if (state.assetTyping) {
          var typed = input('text', notMachine ? 'เช่น ประตูห้องคอนโทรล' : 'ชื่อสิ่งที่เสีย เช่น ปั๊มน้ำ');
          typed.id = 'f-asset';
          typed.value = state.asset || '';
          typed.addEventListener('input', function () {
            state.asset = typed.value;
            if (opts.onChange) opts.onChange();
          });
          typedBox.appendChild(typed);
          typedBox.appendChild(el('small', 'hint', MIC_HINT));
          if (opts.suggestions) suggestions(typed, opts.suggestions);
        }
      } else {
        modeChip('ไม่ระบุเครื่อง', !state.equipmentId, function () { set(''); });
      }
      drawList();
    }
    draw();
  }

  // ช่องรูป 1–3 รูป ใช้ทั้งแจ้งงาน แก้เสร็จหน้างาน และแนบรูปหลังซ่อม
  // รูปย่อมีปุ่ม ✕ ลบ · ปุ่ม "ถ่ายรูป" เปิดกล้องในหน้าแอป · ลิงก์ "หรือเลือกจากอัลบั้ม"
  // state.photos คือรายการรูป (data URL) · opts: label, save (บันทึกแบบร่าง ไม่ส่งได้), rerender (วาดหน้าใหม่หลังรูปเปลี่ยน)
  // คืนกล่องเนื้อหาของช่อง ใส่คำแนะนำต่อท้ายได้
  function photoField(form, state, opts) {
    var save = opts.save || function () {};
    var body = group(form, 'photos', opts.label);
    var thumbs = el('div', 'thumbs');
    for (var i = 0; i < Core.PHOTO_MAX_COUNT; i++) thumbs.appendChild(photoCell(i));
    body.appendChild(thumbs);
    var camera = fileInput(false);
    camera.setAttribute('capture', 'environment');
    var album = fileInput(true);
    var full = state.photos.length >= Core.PHOTO_MAX_COUNT;
    var cameraButton = el('button', 'primary', 'ถ่ายรูป');
    cameraButton.type = 'button';
    cameraButton.disabled = full;
    cameraButton.addEventListener('click', function () { openCamera(); });
    var albumButton = el('button', 'link', 'หรือเลือกจากอัลบั้ม');
    albumButton.type = 'button';
    albumButton.disabled = full;
    albumButton.addEventListener('click', function () { album.click(); });
    body.appendChild(cameraButton);
    body.appendChild(albumButton);
    body.appendChild(camera);
    body.appendChild(album);
    return body;

    // ช่องรูปย่อ 1 ช่อง มีรูปแล้วแสดงปุ่ม ✕ ลบ
    function photoCell(index) {
      var cell = el('div', 'thumb');
      var photo = state.photos[index];
      if (!photo) return cell;
      var img = el('img');
      img.src = photo;
      img.alt = 'รูปที่ ' + (index + 1);
      var remove = el('button', 'thumb-remove', '✕');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'ลบรูปที่ ' + (index + 1));
      remove.addEventListener('click', function () {
        state.photos.splice(index, 1);
        save();
        opts.rerender();
      });
      cell.appendChild(img);
      cell.appendChild(remove);
      return cell;
    }

    function fileInput(multiple) {
      var node = document.createElement('input');
      node.type = 'file';
      node.accept = 'image/*';
      node.multiple = multiple;
      node.className = 'hidden';
      node.addEventListener('change', function () { addPhotos(node.files); });
      return node;
    }

    function addPhotos(files) {
      var room = Core.PHOTO_MAX_COUNT - state.photos.length;
      var picked = Array.prototype.slice.call(files || [], 0, room);
      if (!picked.length) return;
      var dropped = files.length > picked.length;
      cameraButton.disabled = true;
      cameraButton.textContent = 'กำลังย่อรูป…';
      Promise.all(picked.map(resizePhoto))
        .then(function (photos) {
          photos.forEach(function (p) { state.photos.push(p); });
          save();
          opts.rerender();
          if (dropped) {
            showFieldErrors(document.querySelector('form'),
              { photos: 'แนบได้ไม่เกิน ' + Core.PHOTO_MAX_COUNT + ' รูป ใช้เฉพาะรูปแรก ๆ ที่เลือก' });
          }
        })
        .catch(function () {
          opts.rerender();
          showFieldErrors(document.querySelector('form'), { photos: 'อ่านรูปไม่ได้ ลองถ่ายใหม่อีกครั้ง' });
        });
    }

    // กล้องในหน้าแอป: กดถ่ายรูปแล้วเห็นภาพกล้องหลังทันที ไม่ต้องผ่านหน้าเลือก "กล้อง / ไฟล์" ของ LINE บน Android
    // เปิดกล้องในแอปไม่ได้ ใช้แบบเดิมแทน (ช่องไฟล์แบบ capture ซึ่งบน Android จะมีหน้าเลือก "กล้อง / ไฟล์")
    function openCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        camera.click();
        return;
      }
      var overlay = el('div', 'cam');
      var video = el('video');
      video.setAttribute('playsinline', '');
      video.muted = true;
      video.autoplay = true;
      var message = el('p', 'cam-message hidden');
      var strip = el('div', 'cam-strip');
      var count = el('span', 'cam-count');
      var shutter = el('button', 'cam-shutter');
      shutter.type = 'button';
      shutter.setAttribute('aria-label', 'ถ่าย');
      shutter.disabled = true;
      var done = el('button', 'small', 'เสร็จ');
      done.type = 'button';
      // ปุ่มนี้โผล่เฉพาะตอนเปิดกล้องในแอปไม่ได้ (เช่น ไม่ได้อนุญาตกล้อง) ต้องให้ผู้ใช้แตะเอง เพราะเบราว์เซอร์ไม่ยอมเปิดช่องไฟล์ให้โดยไม่มีการแตะ
      var phoneCamera = el('button', 'primary cam-fallback hidden', 'ใช้กล้องแบบเดิม');
      phoneCamera.type = 'button';
      var bar = el('div', 'cam-bar');
      bar.appendChild(count);
      bar.appendChild(shutter);
      bar.appendChild(done);
      overlay.appendChild(video);
      overlay.appendChild(message);
      overlay.appendChild(strip);
      overlay.appendChild(bar);
      overlay.appendChild(phoneCamera);
      document.body.appendChild(overlay);

      var stream = null;
      function close() {
        if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
        overlay.remove();
        opts.rerender();
      }
      function update() {
        count.textContent = 'รูป ' + state.photos.length + '/' + Core.PHOTO_MAX_COUNT;
        strip.innerHTML = '';
        state.photos.forEach(function (photo) {
          var img = el('img');
          img.src = photo;
          img.alt = '';
          strip.appendChild(img);
        });
      }
      function fail(text) {
        message.textContent = text;
        message.classList.remove('hidden');
        shutter.classList.add('hidden');
        phoneCamera.classList.remove('hidden');
      }
      update();
      done.addEventListener('click', close);
      phoneCamera.addEventListener('click', function () { close(); camera.click(); });
      shutter.addEventListener('click', function () {
        var scale = Math.min(1, Core.PHOTO_MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        state.photos.push(canvas.toDataURL('image/jpeg', Core.PHOTO_QUALITY));
        save();
        overlay.classList.add('cam-flash');
        setTimeout(function () { overlay.classList.remove('cam-flash'); }, 150);
        update();
        if (state.photos.length >= Core.PHOTO_MAX_COUNT) close();
      });

      navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
        .then(function (s) {
          stream = s;
          if (!overlay.isConnected) { close(); return; }
          video.srcObject = s;
          return video.play().then(function () { shutter.disabled = false; });
        })
        .catch(function () {
          fail('เปิดกล้องในแอปไม่ได้ (อาจยังไม่ได้อนุญาตให้ใช้กล้อง)');
        });
    }
  }

  // guest (sap-helper 24) = แจ้งงานจากป้ายทดลอง: ตำแหน่งของป้ายเท่านั้น ส่งด้วย guestReport
  function showNewJob(me, guest) {
    loading(guest ? 'ทดลองแจ้งงาน' : 'แจ้งงานใหม่');
    var loc = new URLSearchParams(window.location.search).get('loc') || '';
    (guest ? api('guestOptions', { loc: loc }) : api('reportOptions'))
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        res.data.guest = Boolean(guest);
        // ใบงาน 31: มีตำแหน่ง SAP แล้ว เลือกตำแหน่งและเครื่องแทนพื้นที่ 6 แห่งเดิม (ยังไม่วางข้อมูล = แบบเดิม)
        res.data.sap = readCatalog(res.data.catalog);
        if (res.data.sap) {
          res.data.locations = res.data.sap.locations;
          res.data.equipment = res.data.sap.equipment;
          res.data.areas = [];
        }
        clearDraft(me);
        // เริ่มว่างทุกครั้ง ไม่เติมพื้นที่ของงานก่อน · รหัสคำขอใหม่ต่อการแจ้ง 1 ครั้ง กดส่งซ้ำตอนเน็ตหลุดไม่เกิดงานซ้ำ
        var draft = { clientRequestId: newRequestId(), photos: [], impacts: [], areaCode: '', areaOther: '' };
        // ป้าย QR: ลิงก์ ?loc=รหัสตำแหน่ง เติมตำแหน่งให้ (เฉพาะคนที่ Config QR_REPORT เปิดให้ และมีรายการตำแหน่ง SAP แล้ว)
        var qrCode = new URLSearchParams(window.location.search).get('loc');
        if (qrCode && res.data.sap && res.data.qrReport) {
          var spot = Core.qrLocation(res.data.sap.locations, qrCode);
          draft.qr = { code: qrCode, found: Boolean(spot) };
          if (spot) draft.areaCode = spot.code;
        }
        showReportStep(me, res.data, draft, 1);
      })
      .catch(function () { showError('โหลดหน้าแจ้งงานไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  function showReportStep(me, options, draft, step) {
    var sapMode = Boolean(options.sap);
    // ใบงาน 31: เลือกตำแหน่งก่อน แล้วระบบแนะนำเครื่องในตำแหน่งนั้น (สลับขั้น 2 กับ 3)
    var whereStep = sapMode ? 2 : 3;
    var whatStep = sapMode ? 3 : 2;
    var stepFields = sapMode ? SAP_STEP_FIELDS : STEP_FIELDS;
    draft.step = step;
    var main = screen(options.guest ? 'ทดลองแจ้งงาน' : 'แจ้งงานใหม่');
    if (options.guest) main.appendChild(el('p', 'notice', 'โหมดทดลอง: ลองแจ้งงานได้ทุกขั้น รูปไม่ถูกเก็บ และไม่เปิดงานซ่อมจริง'));
    var rerender = function () { showReportStep(me, options, draft, step); };
    var persist = function () {};

    var progress = el('div', 'progress');
    progress.appendChild(el('span', 'muted', 'ขั้น ' + step + ' จาก 4'));
    var bar = el('div', 'progress-bar');
    bar.appendChild(el('div', 'progress-fill')).style.width = (step * 25) + '%';
    progress.appendChild(bar);
    main.appendChild(progress);

    var form = el('form', 'card');
    form.noValidate = true;
    // ตรวจด้วยกติกาชุดเดียวกับ backend · งานแจ้งแทนที่ใส่เลข Noti ตรวจเลข Noti ด้วย (ใบงาน 12)
    var check = function () {
      var result = Core.validateJob(draft, options);
      if (options.noti && !notiBlocked(options, draft) && String(draft.notiNo || '').trim()) {
        var noti = Core.validateNoti(draft, { NOTI_DIGITS: options.noti.digits, SAP_SHORTTEXT_MAX: options.noti.sapMax });
        Object.keys(noti.fields).forEach(function (k) { result.fields[k] = noti.fields[k]; });
        result.ok = result.ok && noti.ok;
      }
      return result;
    };
    var buildInfo = null;

    if (step === 1) {
      form.appendChild(el('h1', '', 'ถ่ายรูปอาการ'));
      var body = photoField(form, draft, { label: 'รูป 1–3 รูป *', save: persist, rerender: rerender });
      body.appendChild(el('p', 'notice', 'ถ้าทำได้ ถ่าย 1 รูปให้เห็นรอบ ๆ ด้วย ช่างจะหาเจอง่ายขึ้น'));
      // เลขรุ่นแอปและสถานะกล้องในแอป ตัวเล็กสีจาง ใช้ถามผู้ใช้ตอนกล้องมีปัญหา (Android บางเครื่อง LINE ไม่ให้ใช้กล้องในแอป)
      var inAppCamera = navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? 'รองรับ' : 'ไม่รองรับ';
      buildInfo = el('p', 'build-info', 'กล้องในแอป: ' + inAppCamera);
    }

    if (step === whatStep) {
      form.appendChild(el('h1', '', 'อะไรเสีย เกิดอะไรขึ้น'));
      var title = el('p', 'notice');
      var showTitle = function () {
        var value = check().value.title;
        title.textContent = 'ชื่องาน: ' + (value || '-');
      };
      if (sapMode) {
        form.appendChild(el('p', 'muted', 'ที่: ' + locationName(options.sap, draft.areaCode)));
        equipmentPicker(group(form, 'asset', 'อะไรเสีย *'), options.sap, draft, {
          typing: true,
          suggestions: options.assetSuggestions || [],
          onChange: function () { persist(); showTitle(); },
        });
      } else {
        var asset = textField(form, persist, draft, 'asset', 'asset', 'อะไรเสีย', 'เช่น ปั๊มน้ำ สายพาน', showTitle);
        suggestions(asset, options.assetSuggestions || []);
      }
      var symptoms = group(form, 'symptom', 'เกิดอะไรขึ้น *');
      chips(symptoms, options.symptoms.map(function (s) { return { code: s.code, text: s.label }; }), draft.symptomCode,
        function (code) { draft.symptomCode = code; rerender(); });
      if (draft.symptomCode === Core.OTHER) {
        textField(form, persist, draft, 'symptomOther', 'symptomOther', 'พิมพ์อาการ', 'เช่น มีกลิ่นไหม้', showTitle);
      }
      form.appendChild(title);
      showTitle();
    }

    if (step === whereStep) {
      form.appendChild(el('h1', '', 'อยู่ที่ไหน'));
      var fromQr = sapMode && draft.qr && draft.qr.found && !draft.qr.manual;
      if (fromQr) {
        // สแกนป้ายโซนมา: แสดงตำแหน่งจากป้าย ไม่ต้องเลือก · กด "ไม่ใช่ที่นี่" แล้วเลือกเองแบบเดิม
        var qrBox = group(form, 'area', 'ตำแหน่ง *');
        qrBox.appendChild(el('p', 'notice', 'จากป้าย QR: ' + locationName(options.sap, draft.areaCode)));
        qrBox.appendChild(actionButton('small', 'ไม่ใช่ที่นี่? เลือกเอง', function () {
          draft.qr.manual = true;
          draft.areaCode = '';
          draft.equipmentId = '';
          draft.asset = '';
          rerender();
        }));
      } else if (sapMode) {
        if (draft.qr && !draft.qr.found) {
          form.appendChild(el('p', 'warning', 'ป้ายนี้ไม่มีในรายการตำแหน่งแล้ว (รหัส ' + draft.qr.code + ') เลือกตำแหน่งเอง และแจ้งแอดมินให้เปลี่ยนป้าย'));
        }
        locationPicker(group(form, 'area', 'ตำแหน่ง *'), options.sap, draft, {
          frequent: options.frequentLocations || [],
          onChange: function () {
            // ย้ายตำแหน่งแล้วเครื่องที่เลือกไว้ไม่อยู่ในที่ใหม่ ล้างเครื่องออก
            var still = Core.equipmentAt(options.sap.equipment, draft.areaCode).some(function (e) { return e.id === draft.equipmentId; });
            if (draft.equipmentId && draft.equipmentId !== Core.NOT_MACHINE && !still) {
              draft.equipmentId = '';
              draft.asset = '';
            }
            persist();
          },
        });
      } else {
        var areas = group(form, 'area', 'พื้นที่ *');
        chips(areas, options.areas.map(function (a) { return { code: a.code, text: a.name }; }), draft.areaCode,
          function (code) { draft.areaCode = code; rerender(); });
        if (draft.areaCode === Core.OTHER) {
          textField(form, persist, draft, 'areaOther', 'areaOther', 'พิมพ์ชื่อพื้นที่', 'เช่น โรงซ่อมบำรุง');
        }
      }
      var spot = textField(form, persist, draft, 'locationDetail', 'locationDetail', 'ตรงไหน', 'เช่น ชั้น 2 ข้างลิฟต์');
      suggestions(spot, (options.locationSuggestions || {})[draft.areaCode] || []);
    }

    if (step === 4) {
      form.appendChild(el('h1', '', 'ตรวจแล้วส่ง'));
      var value = check().value;
      var strip = el('div', 'thumbs small');
      draft.photos.forEach(function (photo) {
        var img = el('img');
        img.src = photo;
        img.alt = '';
        strip.appendChild(img);
      });
      form.appendChild(summary('รูป', strip, 1));
      form.appendChild(summary('ชื่องาน', el('span', '', value.title), whatStep));
      form.appendChild(summary(sapMode ? 'ตำแหน่ง' : 'พื้นที่', el('span', '', value.areaName), whereStep));
      form.appendChild(summary('ตรงไหน', el('span', '', value.locationDetail), whereStep));
      if (options.noti) {
        form.appendChild(el('p', 'notice', 'แจ้งแทนคนอื่น: ถ้าเปิด Noti ใน SAP แล้ว ใส่เลข Noti ด้านล่าง งานจะเข้าคิวรอซ่อมทันที'));
      }
      var notiGate = null;
      impactChips(form, draft, persist, function () { if (notiGate) notiGate(); });
      // ช่อง "รายละเอียดเพิ่มเติม" เอาออก 20 พ.ย. 2026 (เจ้าของตัดสิน: คนแทบไม่เขียน) · งานเก่าที่มีรายละเอียดยังแสดงในหน้ารายละเอียดงาน
      if (options.noti) {
        var notiNo = field(form, 'notiNo', 'เลข Noti (ถ้าเปิดใน SAP แล้ว)', input('text', options.noti.digits + ' หลัก'), true);
        notiNo.inputMode = 'numeric';
        notiNo.autocomplete = 'off';
        notiNo.value = draft.notiNo || '';
        limitNotiInput(notiNo, options.noti.digits);
        var sap = field(form, 'sapShortText', 'ชื่องาน SAP', input('text', ''));
        sap.maxLength = options.noti.sapMax;
        sap.value = draft.sapShortText || '';
        var sapBox = sap.parentNode;
        sapBox.classList.toggle('hidden', !String(draft.notiNo || '').trim());
        notiNo.addEventListener('input', function () {
          draft.notiNo = notiNo.value;
          var has = Boolean(notiNo.value.trim());
          if (has && !draft.sapShortText) {
            draft.sapShortText = sapMode
              // ใบงาน 31: ชื่องาน SAP พร้อมรหัส XX.YY.ZZ. (งานรั่วยังไม่รู้ประเภท ได้ ?? ให้แก้เอง)
              ? Core.sapDraft({ Title: value.title, Asset: value.asset, SymptomLabel: value.symptomLabel, SymptomCode: draft.symptomCode,
                EquipmentID: draft.equipmentId, AreaCode: draft.areaCode },
                { impacts: draft.impacts, reporterRole: me.role, config: { SAP_SHORTTEXT_MAX: options.noti.sapMax } }).shortText
              : Core.sapShortText(value.title, value.areaName, value.locationDetail, { SAP_SHORTTEXT_MAX: options.noti.sapMax });
            sap.value = draft.sapShortText;
          }
          sapBox.classList.toggle('hidden', !has);
          persist();
        });
        sap.addEventListener('input', function () { draft.sapShortText = sap.value; persist(); });
        // sap-helper 10: รอประเมิน = ซ่อนช่องเลข Noti และไม่ส่ง (notiBlocked) · ค่าที่พิมพ์ไว้ไม่หาย
        var notiBox = notiNo.parentNode;
        var waitNote = el('p', 'notice hidden', 'งานที่ติ๊กผลกระทบต้องรอประเมินก่อนเปิด Noti · ส่งงานไปก่อน แล้วใส่เลข Noti ในหน้ารายละเอียดงานเมื่อประเมินครบ');
        form.insertBefore(waitNote, notiBox);
        notiGate = function () {
          var blocked = notiBlocked(options, draft);
          waitNote.classList.toggle('hidden', !blocked);
          notiBox.classList.toggle('hidden', blocked);
          sapBox.classList.toggle('hidden', blocked || !String(draft.notiNo || '').trim());
        };
        notiGate();
      }
      // sap-helper 22: แอดมิน + สวิตช์เปิด = ปุ่ม "แจ้งซ่อม SAP" ไปหน้าสรุป (sap-helper 25 · คำถามงานรั่วอยู่หน้านั้น) · แขกไม่มีหน้าสรุป จึงถามที่นี่
      if (options.guest && options.sapPhone && draft.symptomCode === 'LEAK') {
        var leakBody = group(form, 'leakType', 'รั่วอะไร *');
        var leakRow = el('div', 'chips');
        options.sapPhone.leakTypes.forEach(function (t) {
          var chip = el('button', 'chip', t.label);
          chip.type = 'button';
          chip.setAttribute('aria-pressed', String(draft.leakType === t.code));
          chip.addEventListener('click', function () { draft.leakType = t.code; rerender(); });
          leakRow.appendChild(chip);
        });
        leakBody.appendChild(leakRow);
      }
      if (options.guest) {
        form.appendChild(el('p', 'muted', 'กดส่งแล้ว คอมของแอดมินจะเปิดหน้า SAP และกรอกให้ดู (ไม่บันทึกจริง)'));
      } else if (options.sapPhone) {
        form.appendChild(el('p', 'muted', '"แจ้งซ่อม SAP" = ส่งงาน แล้วไปหน้าสรุปให้ตรวจและยืนยันส่งเข้า SAP'));
      }
    }

    var formError = el('p', 'error hidden');
    form.appendChild(formError);
    var nav = el('div', 'toolbar');
    if (step > 1) {
      var back = el('button', '', 'ย้อนกลับ');
      back.type = 'button';
      back.addEventListener('click', function () { showReportStep(me, options, draft, step - 1); });
      nav.appendChild(back);
    }
    var next = el('button', 'primary', step < 4 ? 'ถัดไป' : options.guest ? 'ส่ง (ทดลอง)' : 'ส่งงาน');
    next.type = 'submit';
    if (step === 4 && options.sapPhone && !options.guest) {
      var toSap = el('button', '', 'แจ้งซ่อม SAP');
      toSap.type = 'button';
      toSap.addEventListener('click', function () {
        var result = check();
        if (!result.ok && goToFirstError(result.fields)) return;
        if (!result.ok) { showFieldErrors(form, pickFields(result.fields, stepFields[4])); return; }
        sendJob(me, options, draft, toSap, formError, true);
      });
      // แถวของตัวเองเหนือปุ่มย้อนกลับ/ส่งงาน: 3 ปุ่มในแถวเดียวแคบเกินบนจอ 375 px
      toSap.className = 'wide';
      form.appendChild(toSap);
    }
    nav.appendChild(next);
    form.appendChild(nav);
    if (buildInfo) form.appendChild(buildInfo);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var result = check();
      if (step < 4) {
        var fields = pickFields(result.fields, stepFields[step]);
        showFieldErrors(form, fields);
        if (Object.keys(fields).length) return;
        showReportStep(me, options, draft, step + 1);
        return;
      }
      // ขั้นสุดท้ายตรวจทุกข้อ ถ้าขั้นก่อนหน้ายังขาด พากลับไปขั้นนั้น
      if (!result.ok && goToFirstError(result.fields)) return;
      // แขก: งานรั่วต้องเลือกชนิด (คอมใช้ตั้งชื่องาน SAP)
      if (options.guest && draft.symptomCode === 'LEAK' && !draft.leakType) {
        showFieldErrors(form, { leakType: 'เลือกว่ารั่วอะไรก่อน' });
        return;
      }
      sendJob(me, options, draft, next, formError);
    });

    main.appendChild(form);

    // แถวสรุป 1 แถวในขั้น 4 พร้อมปุ่ม "แก้" กลับไปขั้นนั้น
    function summary(name, valueNode, backTo) {
      var line = el('div', 'summary');
      var info = el('div', 'summary-info');
      info.appendChild(el('small', 'muted', name));
      info.appendChild(valueNode);
      line.appendChild(info);
      var edit = el('button', 'small', 'แก้');
      edit.type = 'button';
      edit.addEventListener('click', function () { showReportStep(me, options, draft, backTo); });
      line.appendChild(edit);
      return line;
    }

    function goToFirstError(fields) {
      for (var s = 1; s <= 4; s++) {
        var found = pickFields(fields, stepFields[s]);
        if (Object.keys(found).length) {
          showReportStep(me, options, draft, s);
          showFieldErrors(document.querySelector('form'), found);
          return true;
        }
      }
      return false;
    }
  }

  // ช่องเลข Noti รับเฉพาะตัวเลข และพิมพ์ได้ไม่เกินจำนวนหลักใน Config (NOTI_DIGITS) · วางเลขที่มีเว้นวรรคมาก็ตัดเว้นวรรคให้
  // ต้องผูกก่อนตัวฟังค่าอื่นของช่อง จะได้เก็บค่าที่ตัดแล้ว
  function limitNotiInput(control, digits) {
    control.maxLength = digits;
    control.addEventListener('input', function () {
      var clean = control.value.replace(/\D/g, '').slice(0, digits);
      if (clean !== control.value) control.value = clean;
    });
  }

  // app-simplify 06: คำของผลกระทบในหน้าแจ้งงาน ภาษาหน้างาน · ค่าที่ส่งและป้ายในหน้าอื่นใช้ Core.IMPACT เดิม
  // (NCP: เจ้าของยังไม่ได้ยืนยันความหมายที่โรงงานใช้)
  var IMPACT_ASK = { SAFETY: 'อาจมีคนบาดเจ็บ', PRODUCTION: 'ผลิตไม่ได้ หรือผลิตช้าลง', NCP: 'สินค้าเสีย หรือไม่ได้มาตรฐาน', NONE: 'ไม่มีข้อไหนเลย (งานทั่วไป)' };

  // ใบงาน 27: ผลกระทบบังคับเลือก · 3 ด้านเลือกได้หลายข้อ · "ไม่มีข้อไหนเลย" เลือกเดี่ยว
  // onChange (ไม่บังคับ) เรียกหลังผู้ใช้กดติ๊กเปลี่ยน
  function impactChips(form, draft, persist, onChange) {
    var body = group(form, 'impacts', 'งานนี้ทำให้เกิดอะไร * (เลือกได้หลายข้อ)');
    var row = el('div', 'chips');
    var codes = Object.keys(Core.IMPACT).concat([Core.IMPACT_NONE]);
    function render() {
      row.innerHTML = '';
      codes.forEach(function (code) {
        var chip = el('button', 'chip', IMPACT_ASK[code] || Core.IMPACT[code]);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(draft.impacts.indexOf(code) >= 0));
        chip.addEventListener('click', function () {
          var on = draft.impacts.indexOf(code) >= 0;
          if (code === Core.IMPACT_NONE) draft.impacts = on ? [] : [code];
          else {
            draft.impacts = draft.impacts.filter(function (c) { return c !== Core.IMPACT_NONE && c !== code; });
            if (!on) draft.impacts.push(code);
          }
          persist();
          render();
          if (onChange) onChange();
        });
        row.appendChild(chip);
      });
    }
    render();
    body.appendChild(row);
    body.appendChild(el('small', 'muted', 'ไม่แน่ใจ เลือกข้อที่ใกล้ที่สุด หัวหน้ากะแก้ให้ได้'));
    body.appendChild(el('small', 'muted', 'ไลน์หยุดหรือมีคนเสี่ยงอันตราย โทรแจ้งก่อน แล้วค่อยแจ้งในระบบ'));
  }

  // หมายเหตุในประวัติ: แปลงรหัสผลกระทบและการประเมินเป็นภาษาไทย ("SAFETY,PRODUCTION" → "ความปลอดภัย, การผลิต"
  // · "DEPT:HIGH · กั้นพื้นที่" → "หัวหน้าแผนก: ด่วน · กั้นพื้นที่") การกระทำอื่นแสดงตามเดิม
  function historyNote(h) {
    var label = function (c) { return c === Core.IMPACT_NONE ? Core.IMPACT_NONE_LABEL : Core.IMPACT[c] || c; };
    if (h.action === 'IMPACT' || h.action === 'IMPACT_REMOVE') return h.note.split(',').map(label).join(', ');
    // sap-helper 09: "SAFETY:SERIOUS:PATROL · ..." → "จป: High · พบจาก Safety Patrol · ..." (แถวเก่าเป็นระดับความเร่งด่วน)
    // app-simplify 01: "SAFETY:MINOR:GENERAL+DEPT_HEAD" → "หัวหน้าแผนก (แทน จป): Low"
    var p = h.action === 'ASSESS' && Core.parseAssessNote(h.note);
    if (!p) return h.note;
    var safety = p.assessor === 'SAFETY';
    var hazard = safety && Core.HAZARD[p.code];
    var level = hazard || Core.LEVEL[p.code] || p.code;
    return Core.assessorLabel(safety ? 'SAFETY' : 'DEPT', p.proxy) + ': ' + level + (hazard ? foundFromText(p.foundFrom) : '') + (p.note ? ' · ' + p.note : '');
  }

  // " · พบจาก Safety Patrol" · งานทั่วไป (ค่าเริ่มต้น) หรือว่างไม่แสดง
  function foundFromText(code) {
    return code && code !== Core.FOUND_FROM_GENERAL ? ' · พบจาก ' + (Core.FOUND_FROM[code] || code) : '';
  }

  // ป้ายผลกระทบในรายการ (ใบงาน 27): รอประเมิน · ระดับด่วนมาก/ด่วน
  function impactBadges(impact) {
    var box = el('span', 'badges');
    if (!impact) return box;
    if (impact.level === 'URGENT') box.appendChild(badge('ด่วนมาก', 'err'));
    else if (impact.level === 'HIGH') box.appendChild(badge('ด่วน', 'warn'));
    if (impact.pending.length) {
      box.appendChild(badge('รอประเมิน · ' + impact.pending.map(function (c) { return Core.ASSESSOR[c] || Core.IMPACT[c]; }).join(', '), 'info'));
    }
    return box;
  }

  // เลือกเฉพาะข้อความผิดของช่องที่ระบุ (ข้อผิดของช่อง "อื่น ๆ" แสดงใต้กลุ่มปุ่มที่อยู่ติดกัน)
  function pickFields(fields, names) {
    var out = {};
    names.forEach(function (name) {
      if (fields[name]) out[name] = fields[name];
    });
    return out;
  }

  // sap-helper 10: กติกาประเมินก่อนเปิด Noti เปิดใช้แล้ว + ติ๊กผลกระทบที่ต้องมีคนประเมิน = ใส่เลข Noti ตอนแจ้งงานไม่ได้
  function notiBlocked(options, draft) {
    return Boolean(options.noti && options.noti.assessFirst) && Core.assessorsFor(draft.impacts || []).length > 0;
  }

  // toSap (sap-helper 22) = ปุ่ม "แจ้งซ่อม SAP" ของแอดมิน
  function sendJob(me, options, draft, button, formError, toSap) {
    var label = button.textContent;
    button.disabled = true;
    button.textContent = 'กำลังส่ง…';
    formError.classList.add('hidden');
    // sap-helper 24: แขกไม่ส่งรูป ไม่มีเลข Noti · ส่งรหัสป้ายให้หลังบ้านตรวจตำแหน่ง
    var guest = Boolean(options.guest);
    api(guest ? 'guestReport' : 'createJob', {
      loc: guest ? new URLSearchParams(window.location.search).get('loc') || '' : undefined,
      photos: guest ? undefined : draft.photos,
      asset: draft.asset,
      symptomCode: draft.symptomCode,
      symptomOther: draft.symptomOther,
      areaCode: draft.areaCode,
      // ใบงาน 31: รหัสเครื่องหรือ NOT_MACHINE (ไม่ส่งตอนยังไม่มีตำแหน่ง SAP)
      equipmentId: options.sap ? draft.equipmentId || '' : undefined,
      areaOther: draft.areaOther,
      locationDetail: draft.locationDetail,
      detail: draft.detail,
      clientRequestId: draft.clientRequestId,
      impacts: draft.impacts,
      // งานแจ้งแทนพร้อมเลข Noti (เฉพาะหัวหน้ากะและแอดมิน backend ตรวจสิทธิ์ซ้ำ)
      // sap-helper 10: ช่องเลข Noti ที่ซ่อนเพราะรอประเมิน ไม่ส่ง (ค่าที่พิมพ์ไว้ยังอยู่ในแบบร่าง เอาติ๊กออกแล้วกลับมา)
      notiNo: options.noti ? (notiBlocked(options, draft) ? '' : draft.notiNo) : undefined,
      sapShortText: options.noti ? (notiBlocked(options, draft) ? '' : draft.sapShortText) : undefined,
      sendToSap: toSap ? true : undefined,
      leakType: guest && draft.symptomCode === 'LEAK' ? draft.leakType : undefined,
    })
      .then(function (res) {
        if (res.ok && guest) return showGuestSent(me, res.data);
        if (res.ok) {
          clearDraft(me);
          sendConfirmMessage(res.data.jobId);
          if (!toSap) return showJobSent(me, res.data);
          var jobId = res.data.jobId;
          return showSapSummary(me, jobId, { label: '‹ รายละเอียดงาน', go: function (n) { showJob(me, jobId, undefined, n); } },
            'ส่งงาน ' + jobId + ' แล้ว · ยังไม่เข้า SAP ตรวจข้อมูลแล้วกดยืนยันด้านล่าง');
        }
        var fields = res.error.details && res.error.details.fields;
        if (fields && fields.leakType) showFieldErrors(document.querySelector('form'), { leakType: fields.leakType });
        formError.textContent = res.error.message;
        formError.classList.remove('hidden');
      })
      .catch(function () {
        formError.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกด "' + label + '" อีกครั้ง ข้อมูลที่กรอกไว้ยังอยู่ครบ';
        formError.classList.remove('hidden');
      })
      .then(function () {
        button.disabled = false;
        button.textContent = label;
      });
  }

  // ส่งข้อความ "แจ้งงาน R-xxxx-xxx" เข้าแชทในนามผู้ใช้ แล้ว webhook ตอบกลับเป็นการ์ดยืนยัน (ใบงาน 07)
  // ต้องเป็นข้อความตัวอักษร เพราะ Flex ที่ส่งจาก LIFF ไม่ทำให้เกิด webhook
  // ใช้ได้เฉพาะตอนเปิดแอปจากห้องแชท ส่งไม่ได้ก็ข้ามไปเงียบ ๆ หน้าสำเร็จแสดงเลขงานอยู่แล้ว
  function sendConfirmMessage(jobId) {
    sendChatText('แจ้งงาน ' + jobId);
  }

  // ส่งข้อความตัวอักษรเข้าแชทในนามผู้ใช้ (ใบงาน 07 และ 13) ส่งไม่ได้ก็ข้ามไปเงียบ ๆ
  function sendChatText(text) {
    try {
      if (!liff.isInClient()) return;
      liff.sendMessages([{ type: 'text', text: text }]).catch(function () { /* ข้ามไปเงียบ ๆ */ });
    } catch (e) { /* ข้ามไปเงียบ ๆ */ }
  }

  // หน้าส่งงานสำเร็จ
  function showJobSent(me, job) {
    var main = screen('ส่งงานแล้ว');
    var card = el('section', 'card done');
    card.appendChild(el('div', 'done-mark', '✓'));
    card.appendChild(el('p', 'muted', 'เลขงาน'));
    card.appendChild(el('p', 'job-id', job.jobId));
    card.appendChild(el('p', '', job.title));
    card.appendChild(el('p', 'notice', job.status === 'IN_REPAIR' ? 'เปิด Noti แล้ว งานเข้าคิวรอซ่อมของช่างทันที'
      : 'หัวหน้ากะแผนก' + job.department + ' จะเปิด Noti ใน SAP ให้'));
    var close = el('button', 'primary', 'กลับไปที่แชท');
    close.addEventListener('click', function () { liff.closeWindow(); });
    var again = el('button', '', 'แจ้งงานอีกงาน');
    again.addEventListener('click', function () { showNewJob(me); });
    card.appendChild(close);
    card.appendChild(again);
    main.appendChild(card);
  }

  // sap-helper 24: หน้าส่งแล้วของแขก (สั้น ๆ หน้าเดียว ไม่มีลิงก์ไปหน้าอื่นของระบบ)
  function showGuestSent(me, job) {
    var main = screen('ส่งแล้ว (ทดลอง)');
    var card = el('section', 'card done');
    card.appendChild(el('div', 'done-mark', '✓'));
    card.appendChild(el('p', 'muted', 'เลขงานทดลอง'));
    card.appendChild(el('p', 'job-id', job.jobId));
    card.appendChild(el('p', 'notice', 'ส่งให้คอมของแอดมินแล้ว คอมจะเปิดหน้า SAP และกรอกให้ดูภายในประมาณ 1 นาที (ไม่บันทึกจริง)'));
    var again = el('button', 'primary', 'ลองแจ้งอีกงาน');
    again.addEventListener('click', function () { showNewJob(me, true); });
    card.appendChild(again);
    main.appendChild(card);
  }

  // ---------- งานของฉัน ----------

  var MY_FILTERS = [
    ['ทั้งหมด', null],
    ['รอเปิด Noti', ['PENDING_NOTI']],
    ['กำลังซ่อม', ['IN_REPAIR']],
    ['เสร็จแล้ว', ['REPAIRED', 'CLOSED']],
  ];

  function showMyJobs(me, filterIndex, notice) {
    loading('งานของฉัน');
    api('listMyJobs')
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        renderMyJobs(me, res.data, filterIndex || 0, notice);
      })
      .catch(function () { showError('โหลดงานของฉันไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  function renderMyJobs(me, data, filterIndex, notice) {
    var jobs = data.jobs;
    var main = screen('งานของฉัน');
    if (notice) main.appendChild(el('p', 'success', notice));
    // app-simplify 04: งานที่ซ่อมเสร็จแล้วรอผู้แจ้งยืนยัน อยู่บนสุด กดหายแล้ว/ยังไม่หายได้เลย (สเปกข้อ 16)
    var waiting = data.confirm;
    if (waiting && waiting.count) {
      var group = el('section', 'card');
      group.appendChild(groupHead('h2', waiting.title, waiting.count, false));
      waiting.jobs.forEach(function (job) { group.appendChild(confirmCard(me, job, filterIndex, data.now)); });
      main.appendChild(group);
    }
    var bar = el('div', 'chips filters');
    MY_FILTERS.forEach(function (filter, index) {
      var count = jobs.filter(function (j) { return !filter[1] || filter[1].indexOf(j.status) >= 0; }).length;
      var chip = el('button', 'chip', filter[0] + ' ' + count);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(index === filterIndex));
      chip.addEventListener('click', function () { renderMyJobs(me, data, index); });
      bar.appendChild(chip);
    });
    main.appendChild(bar);

    var statuses = MY_FILTERS[filterIndex][1];
    var shown = jobs.filter(function (j) { return !statuses || statuses.indexOf(j.status) >= 0; });
    var card = el('section', 'card');
    if (!jobs.length) card.appendChild(el('p', 'muted', 'ยังไม่เคยแจ้งงาน กด "แจ้งงานใหม่" ที่เมนูในแชทเพื่อเริ่ม'));
    else if (!shown.length) card.appendChild(el('p', 'muted', 'ไม่มีงานในกลุ่มนี้'));
    shown.forEach(function (job) {
      var item = el('button', 'job');
      item.type = 'button';
      item.addEventListener('click', function () {
        showJob(me, job.jobId, { label: '‹ งานของฉัน', go: function () { showMyJobs(me, filterIndex); } });
      });
      var label = Core.JOB_STATUS_LABEL[job.status] || [job.status, 'off'];
      var head = el('div', 'job-head');
      head.appendChild(badge(label[0], label[1]));
      head.appendChild(el('small', 'muted', job.jobId));
      item.appendChild(head);
      item.appendChild(el('strong', '', job.title));
      item.appendChild(el('small', 'muted', [job.areaName, job.locationDetail].filter(Boolean).join(' · ')));
      item.appendChild(el('small', 'muted', 'แจ้งเมื่อ ' + shortTime(job.createdAt)));
      if (job.followUp) item.appendChild(followUpBadges(job.followUp));
      if (job.impact) item.appendChild(impactBadges(job.impact));
      // ใบงาน 29: ช่างซ่อมเสร็จแล้ว รอผู้แจ้งไปดูแล้วกดยืนยัน · มีกลุ่มรอคุณยืนยันด้านบนแล้ว (ใบ 04) ไม่ต้องติดป้ายซ้ำ
      if (job.needsConfirm && !(data.confirm && data.confirm.count)) item.appendChild(badge('ซ่อมเสร็จ รอคุณยืนยัน', 'warn'));
      card.appendChild(item);
    });
    main.appendChild(card);
  }

  // การ์ดรอคุณยืนยัน (mockup ฉบับ 3): รูปหลังซ่อม บันทึกช่าง · หายแล้ว = confirmRepair · ยังไม่หาย = แผ่นบังคับเหตุผล แล้ว rejectRepair
  function confirmCard(me, job, filterIndex, now) {
    var back = function (n) { showMyJobs(me, filterIndex, n); };
    var card = el('div', 'tcard');
    var info = el('button', 'tcard-info');
    info.type = 'button';
    info.appendChild(el('strong', '', job.title));
    info.appendChild(el('small', 'muted', job.jobId + ' · ' + (job.repairedBy ? 'ช่าง ' + job.repairedBy + ' ' : 'ช่าง') +
      'ซ่อมเสร็จ ' + Core.ageText(job.repairedAt || job.since, now) + 'ก่อน'));
    if (job.repairNote) info.appendChild(el('small', 'muted', '"' + job.repairNote + '"'));
    info.addEventListener('click', function () { showJob(me, job.jobId, { label: '‹ งานของฉัน', go: back }); });
    var top = el('div', 'tcard-top');
    top.appendChild(job.thumb ? thumbImage(job.jobId, job.thumb, true) : el('div', 'thumb'));
    top.appendChild(info);
    card.appendChild(top);
    card.appendChild(el('p', 'muted', 'ไปดูที่เครื่องแล้ว อาการหายไหม'));
    var error = el('p', 'error hidden');
    var buttons = el('div', 'btn-row');
    var ok = actionButton('primary small', 'หายแล้ว', function () {
      sheetSubmit(ok, 'กำลังส่ง…', error, function () { return api('confirmRepair', { jobId: job.jobId }); },
        function () { back('ขอบคุณ ส่งให้หัวหน้ากะปิดงาน ' + job.jobId + ' แล้ว'); });
    });
    buttons.appendChild(ok);
    buttons.appendChild(actionButton('small', 'ยังไม่หาย', function () { notFixedSheet(job, back); }));
    card.appendChild(buttons);
    card.appendChild(error);
    return card;
  }

  // ยังไม่หายจากรายการ: เหตุผลบังคับ (rejectRepair ตรวจซ้ำ) งานกลับไปให้ช่างทันที
  function notFixedSheet(job, back) {
    openSheet(function (sheet, close) {
      sheet.appendChild(el('h2', '', 'ยังไม่หาย'));
      sheet.appendChild(el('p', 'muted', job.title + ' · ' + job.jobId));
      var form = el('form');
      form.noValidate = true;
      var reason = '';
      textArea(form, 'reason', 'ยังไม่หายตรงไหน (บังคับ)', 'เช่น ยังซึมที่ข้อต่อด้านล่าง', '', function (text) { reason = text; });
      sheet.appendChild(form);
      sheet.appendChild(el('p', 'notice', 'งานกลับไปให้ช่างซ่อมต่อ พร้อมข้อความนี้'));
      var error = el('p', 'error hidden');
      sheet.appendChild(error);
      var ok = actionButton('primary', 'ส่งกลับให้ช่าง', function () {
        var fields = reason.trim() ? {} : { reason: 'กรุณาบอกว่ายังไม่หายตรงไหน' };
        showFieldErrors(form, fields);
        if (fields.reason) return;
        sheetSubmit(ok, 'กำลังส่ง…', error, function () { return api('rejectRepair', { jobId: job.jobId, reason: reason.trim() }); },
          function () { close(); back('ส่ง ' + job.jobId + ' กลับให้ช่างแล้ว'); });
      });
      form.addEventListener('submit', function (event) { event.preventDefault(); ok.click(); });
      sheet.appendChild(ok);
      sheet.appendChild(actionButton('', 'ยกเลิก', close));
    });
  }

  // ---------- รายละเอียดงาน (ใบงาน 08 · docs/design/UI.md หัวข้อ "หน้ารายละเอียดงาน") ----------

  // ชื่อการกระทำในประวัติ (Action ในชีต StatusLog ตาม SPEC)
  var ACTION_LABEL = {
    CREATE: 'แจ้งงาน',
    // sap-helper 25: แอดมินกดยืนยันบนหน้าสรุป (งานแขกและแถวก่อนใบ 25 = สั่งตอนแจ้งงาน)
    SAP_REQUEST: 'ส่งเข้า SAP จากมือถือ',
    EDIT: 'แก้ไขงาน',
    ADD_NOTI: 'เปิด Noti',
    CANCEL: 'ยกเลิกงาน',
    CLOSE_NO_NOTI: 'แก้เสร็จหน้างาน',
    REPAIRED: 'ซ่อมเสร็จ',
    CLOSE: 'ปิดงาน',
    SEND_BACK: 'ส่งกลับให้ช่าง',
    FOLLOW_UP: 'บันทึกการตาม',
    CONFIRM: 'ผู้แจ้งยืนยันว่าหายแล้ว',
    NOT_FIXED: 'ผู้แจ้งแจ้งว่ายังไม่หาย',
    SELF_FIX: 'ผู้แจ้งแก้เอง',
    IMPACT: 'ติ๊กผลกระทบ',
    IMPACT_REMOVE: 'เอาผลกระทบออก',
    // หัวหน้าแผนกประเมินความเร่งด่วน · จป ประเมินระดับอันตราย (sap-helper 09) หมายเหตุบอกว่าใครประเมินอะไร
    ASSESS: 'ประเมิน',
    // sap-helper 15: เปิด Noti ด้วยโปรแกรมบนคอม (หมายเหตุบอกคอม บัญชี Windows และ User SAP)
    SAP_LOCK: 'กดเปิด Noti ที่คอม',
    SAP_FILLED: 'โปรแกรมกรอก IW21 แล้ว',
    SAP_NOT_SAVED: 'ออกจาก IW21 โดยไม่บันทึก',
    SAP_TIMEOUT: 'เปิด Noti ที่คอม ไม่มีผลกลับมา',
    SAP_ERROR: 'โปรแกรมเปิด Noti หยุด',
    // sap-helper 16: ค่าที่บันทึกจริงใน SAP (หมายเหตุบอกช่องที่คนกรอกเอง เติม หรือแก้)
    SAP_RESULT: 'ค่าที่บันทึกใน SAP',
    // sap-helper 17: แท็บรอทำใน SAP (หมายเหตุบอกคำสั่งในแอป คนตัดสิน และคนกด)
    SAP_DONE_MANUAL: 'ทำใน SAP เองแล้ว',
    SAP_SKIPPED: 'ไม่ต้องทำใน SAP แล้ว',
    // sap-helper 19: รอบตรวจสถานะของโปรแกรม (หมายเหตุบอกสถานะ เลข Noti และคอม)
    SAP_STATUS: 'สถานะใน SAP เปลี่ยน',
    SAP_DONE: 'ทำใน SAP แล้ว',
    // sap-helper 31: แอดมินปิดงานบนมือถือ แล้วคอมปิด Noti เอง
    SAP_CLOSE_REQUEST: 'สั่งคอมปิด Noti',
    SAP_CLOSE_LOCK: 'คอมรับคำสั่งปิด Noti',
    SAP_CLOSE_FAILED: 'คอมปิด Noti ไม่ได้',
  };

  // nav คือหน้าที่เปิดมา { label, go(notice) } ใช้ทำปุ่มย้อนกลับ (ไม่มีถ้าเปิดจากลิงก์ตรง)
  function showJob(me, jobId, nav, notice) {
    loading('รายละเอียดงาน');
    api('jobDetail', { jobId: jobId })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        renderJob(me, res.data, nav, notice);
      })
      .catch(function () { showError('โหลดรายละเอียดงานไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  // ปุ่มย้อนกลับด้านบนของหน้า
  function backButton(main, nav) {
    if (!nav) return;
    var back = el('button', 'small back', nav.label);
    back.type = 'button';
    back.addEventListener('click', function () { nav.go(); });
    main.appendChild(back);
  }

  // ป้ายสถานะ + ป้ายค้าง (หน้ารายละเอียด) งานที่ถูกส่งกลับใช้ป้ายส้ม "ส่งกลับ" แทน "กำลังซ่อม"
  function statusBadges(status, overdue, sentBack) {
    var box = el('span', 'badges');
    var label = Core.JOB_STATUS_LABEL[status] || [status, 'off'];
    box.appendChild(sentBack ? badge('ส่งกลับ', 'back') : badge(label[0], label[1]));
    if (overdue && overdue.overdue) box.appendChild(badge('ค้างเกิน ' + overdue.limit, 'err'));
    return box;
  }

  // sap-helper 19: "Noti 1080 2521 · ปิดใน SAP แล้ว (ตรวจเมื่อ ... จากคอมกลาง) · ในแอปยังกำลังซ่อม" + คำแนะนำ
  function sapMismatchBox(job, m) {
    var box = el('p', 'error');
    box.appendChild(el('b', '', 'สถานะไม่ตรงกับ SAP'));
    box.appendChild(document.createElement('br'));
    box.appendChild(document.createTextNode('Noti ' + Core.formatNoti(m.notiNo) + ' · '));
    box.appendChild(el('b', '', m.label));
    var label = Core.JOB_STATUS_LABEL[job.status] || [job.status];
    box.appendChild(document.createTextNode(' (ตรวจเมื่อ ' + shortTime(m.at) + ' จากคอมกลาง)'));
    box.appendChild(document.createElement('br'));
    box.appendChild(document.createTextNode('ในแอปยัง' + label[0] + ' · '));
    box.appendChild(document.createTextNode(m.advice));
    return box;
  }

  // ข้อความนำหน้าเหตุผลที่ส่งกลับ: ผู้แจ้งบอกว่ายังไม่หาย (ใบงาน 29) · งานแก้เองที่ถูกส่งกลับ (ใบงาน 25) · หัวหน้ากะส่งกลับให้ช่าง
  function sentBackText(data) {
    if (data.sentBack.byReporter) return 'ผู้แจ้งบอกว่ายังไม่หาย: ';
    return data.job.status === 'PENDING_NOTI' ? 'หัวหน้ากะส่งกลับ: ' : 'ส่งกลับให้ช่าง: ';
  }

  // ป้ายการยืนยันในคิวรอปิด (ใบงาน 25, 29)
  function confirmBadge(job) {
    if (job.selfFix) return badge('ผู้แจ้งแก้เอง · ไม่มี Noti', 'off');
    if (job.reporterConfirm === 'CONFIRMED') return badge('ผู้แจ้งยืนยันแล้ว', 'ok');
    if (job.reporterConfirm === 'WAITING') return badge('รอผู้แจ้งยืนยัน', 'info');
    if (job.reporterConfirm === 'LATE') return badge('ผู้แจ้งยังไม่ยืนยัน', 'warn');
    return null;
  }

  // ป้ายเดียวของงานในรายการ: ไม่ตรงกับ SAP > ค้าง > ส่งกลับ > สถานะ
  function listBadge(job, short) {
    if (job.sapMismatch) return badge(short ? 'ไม่ตรง SAP' : 'ไม่ตรงกับ SAP', 'err');
    if (job.overdue) return badge(short ? 'ค้าง' : 'ค้างเกิน ' + job.overdueLimit, 'err');
    if (job.sentBack) return badge('ส่งกลับ', 'back');
    var label = Core.JOB_STATUS_LABEL[job.status] || [job.status, 'off'];
    return badge(label[0], label[1]);
  }

  // ---------- บันทึกการตาม (ใบงาน 21) ----------

  // วันนัดแบบสั้น 2026-11-08 → "8/11"
  function dayMonth(date) {
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(date || ''));
    return m ? Number(m[2]) + '/' + Number(m[1]) : '';
  }

  // ป้ายการตามในรายการ: มีคำตอบ = "เหตุผล · นัด 8/11" · รอคำตอบ = ป้ายแดง
  function followUpBadges(followUp) {
    var box = el('span', 'badges');
    if (followUp.state === 'AWAITING') box.appendChild(badge('รอคำตอบ', 'err'));
    else if (followUp.state === 'ANSWERED') box.appendChild(badge(followUp.reason + ' · นัด ' + dayMonth(followUp.nextDate), 'off'));
    return box;
  }

  // กล่องบันทึกการตามในหน้ารายละเอียด (งานกำลังซ่อม): บันทึกล่าสุด หรือบอกว่ารอคำตอบ + ปุ่มบันทึก (ช่าง Planner แอดมิน)
  function followUpCard(me, data, self) {
    var f = data.followUp;
    var canRecord = data.actions && data.actions.followUp;
    if (!f || (!f.state && !f.last && !canRecord)) return null;
    var card = el('section', 'card');
    var head = el('div', 'job-head');
    head.appendChild(el('h2', 'card-title', 'บันทึกการตาม'));
    if (f.state) head.appendChild(followUpBadges({ state: f.state, reason: 'มีคำตอบ', nextDate: f.last && f.last.nextDate }));
    card.appendChild(head);
    if (f.last) {
      card.appendChild(row('ช้าเพราะ', el('span', '', f.last.reason)));
      card.appendChild(row('นัดตาม', el('span', '', dayMonth(f.last.nextDate) + (f.state === 'AWAITING' ? ' (ถึงวันนัดแล้ว)' : ''))));
      if (f.last.note) card.appendChild(el('p', 'notice', f.last.note));
      card.appendChild(el('small', 'muted', 'บันทึกโดย ' + (f.last.by || '-') + ' · ' + shortTime(f.last.at)));
    } else if (f.state === 'AWAITING') {
      card.appendChild(el('p', 'muted', 'งานค้างแล้ว ยังไม่มีใครบอกว่าช้าเพราะอะไร'));
    } else {
      card.appendChild(el('p', 'muted', 'ถ้างานนี้ต้องรอ บอกเหตุผลและวันนัดตาม ให้หัวหน้ากะและผู้แจ้งรู้'));
    }
    if (canRecord) {
      card.appendChild(actionButton(f.state === 'AWAITING' ? 'primary' : '', f.last ? 'บันทึกการตามใหม่' : 'บันทึกการตาม',
        function () { showFollowUp(me, data, self); }));
    }
    return card;
  }

  // ฟอร์มบันทึกการตาม: เหตุผล (ปุ่มเลือก "อื่น ๆ" ต้องพิมพ์) + หมายเหตุ + วันนัด (ปุ่มลัด หรือเลือกวัน ไกลสุดตามความด่วนของงาน)
  function showFollowUp(me, data, nav) {
    var job = data.job;
    var opts = data.followUpForm;
    var main = screen('บันทึกการตาม');
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'บันทึกการตาม'));
    form.appendChild(el('p', 'notice', 'บอกหัวหน้ากะและผู้แจ้งว่าช้าเพราะอะไร และจะตามอีกครั้งวันไหน งานยังนับค้างตามเดิม'));

    var box = el('fieldset', 'field');
    box.dataset.field = 'reason';
    box.appendChild(el('legend', '', 'ช้าเพราะ *'));
    opts.reasons.forEach(function (r) {
      var option = el('label', 'choice');
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'reason';
      radio.value = r.code;
      option.appendChild(radio);
      option.appendChild(el('span', '', r.label));
      box.appendChild(option);
    });
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);

    var noteValue = '';
    var note = textArea(form, 'note', 'หมายเหตุ (ไม่บังคับ)', 'เช่น สั่งซีลแล้ว ของเข้าวันพฤหัส', '', function (text) { noteValue = text; });
    var noteLabel = note.parentNode.querySelector('label');
    box.addEventListener('change', function () {
      var picked = form.querySelector('input[name="reason"]:checked');
      noteLabel.textContent = picked && picked.value === Core.OTHER ? 'รออะไร *' : 'หมายเหตุ (ไม่บังคับ)';
    });

    var dateBody = group(form, 'nextDate', 'นัดตามอีกครั้ง *');
    var date = input('date', '');
    date.min = opts.minDate;
    date.max = opts.maxDate;
    // นัดได้ไกลสุดกี่วันตามความด่วน (backend ส่งช่วงวันมา: ด่วนมาก 1 · ด่วน 3 · ปกติและยังไม่ประเมิน 7 · ไม่เร่งด่วน 30)
    // ปุ่มลัดที่เลยวันไกลสุดไม่แสดง (เดิมกดแล้วไม่ผ่านเสมอ)
    var maxDays = Math.round((Date.parse(opts.maxDate) - Date.parse(opts.minDate)) / 86400000) + 1;
    var shortcuts = [['พรุ่งนี้', 0], ['อีก 3 วัน', 2], ['อีก 7 วัน', 6]].map(function (s) {
      return { text: s[0], date: Core.addDays(opts.minDate, s[1]) };
    }).filter(function (s) { return s.date <= opts.maxDate; });
    var bar = el('div', 'chips');
    function mark() {
      Array.prototype.forEach.call(bar.childNodes, function (chip, i) {
        chip.setAttribute('aria-pressed', String(shortcuts[i] && shortcuts[i].date === date.value));
      });
    }
    shortcuts.forEach(function (s) {
      var chip = el('button', 'chip', s.text);
      chip.type = 'button';
      chip.addEventListener('click', function () { date.value = s.date; mark(); });
      bar.appendChild(chip);
    });
    dateBody.appendChild(bar);
    dateBody.appendChild(el('small', 'muted', 'หรือเลือกวัน (งานนี้นัดได้ไกลสุด ' + maxDays + ' วันตามความด่วน ถ้ารอนานกว่านั้น บันทึกใหม่เมื่อถึงวันนัด)'));
    dateBody.appendChild(date);
    date.addEventListener('change', mark);
    date.addEventListener('input', mark);

    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'primary', 'บันทึกการตาม');
    submit.type = 'submit';
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var picked = form.querySelector('input[name="reason"]:checked');
      var payload = { jobId: job.jobId, reason: picked ? picked.value : '', note: noteValue.trim(), nextDate: date.value };
      var fields = {};
      if (!payload.reason) fields.reason = 'กรุณาเลือกเหตุผลที่ช้า';
      if (payload.reason === Core.OTHER && !payload.note) fields.note = 'กรุณาบอกว่ารออะไร';
      if (!payload.nextDate) fields.nextDate = 'กรุณาเลือกวันนัดตาม';
      else if (payload.nextDate < opts.minDate || payload.nextDate > opts.maxDate) {
        fields.nextDate = maxDays > 1 ? 'เลือกวันพรุ่งนี้ถึงอีก ' + maxDays + ' วัน' : 'งานนี้นัดได้แค่พรุ่งนี้';
      }
      showFieldErrors(form, fields);
      if (Object.keys(fields).length) return;
      submit.disabled = true;
      submit.textContent = 'กำลังบันทึก…';
      error.classList.add('hidden');
      api('addFollowUp', payload)
        .then(function (res) {
          if (res.ok) return nav.go('บันทึกการตามแล้ว · นัดตาม ' + dayMonth(payload.nextDate));
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'บันทึกการตาม';
        })
        .catch(function () {
          error.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'บันทึกการตาม';
        });
    });
    main.appendChild(form);
  }

  // ปุ่มปลดงานที่ติดคอม (ข้อ 4 · เจ้าของ 11 ธ.ค. 2026): ใช้เมื่อคอมดับหรือปิดโปรแกรมไปแล้วเท่านั้น
  function releaseSapButton(me, job, nav) {
    var box = el('div', '');
    var error = el('p', 'error hidden');
    var button = actionButton('small', 'คอมดับหรือปิดโปรแกรมไปแล้ว? ปลดงานนี้', function () {
      if (!window.confirm('ปลดงาน ' + job.jobId + ' ออกจากคอม?\n\nใช้เมื่อคอมดับหรือปิดโปรแกรมไปแล้วเท่านั้น\n' +
        'ตรวจใน SAP ก่อนว่ายังไม่มี Noti ของงานนี้ (ถ้ามีแล้ว ใส่เลข Noti เองในหน้านี้แทน)')) return;
      sheetSubmit(button, 'กำลังปลด…', error, function () { return api('releaseSapLock', { jobId: job.jobId, checkedSap: true }); },
        function (res) {
          showJob(me, job.jobId, nav, res.data.cancelled ? 'ปลดงานแล้ว · งานแขกถูกยกเลิก' : 'ปลดงานแล้ว · กด "แจ้งซ่อม SAP อีกครั้ง" ได้');
        });
    });
    box.appendChild(button);
    box.appendChild(error);
    return box;
  }

  function renderJob(me, data, nav, notice) {
    var job = data.job;
    var main = screen('รายละเอียดงาน');
    backButton(main, nav);
    if (notice) main.appendChild(el('p', 'success', notice));
    // หน้านี้ในฐานะหน้าที่กลับมาได้ (จากฟอร์มแก้ เปิด Noti ยกเลิก ฯลฯ)
    var self = { label: '‹ รายละเอียดงาน', go: function (n) { showJob(me, job.jobId, nav, n); } };

    var card = el('section', 'card');
    var head = el('div', 'job-head');
    head.appendChild(statusBadges(job.status, data.overdue, data.sentBack));
    head.appendChild(el('small', 'muted', job.jobId));
    card.appendChild(head);
    card.appendChild(el('h1', '', job.title));
    // ใบงาน 31: งานใหม่เก็บรหัสตำแหน่ง SAP (มีขีด เช่น X001-PD01) งานเก่าเป็นพื้นที่ 6 แห่งเดิม
    var sapPlace = /-/.test(job.areaCode || '');
    card.appendChild(row(sapPlace ? 'ตำแหน่ง' : 'พื้นที่', el('span', '', [job.areaName, job.locationDetail].filter(Boolean).join(' · '))));
    card.appendChild(row('อาการ', el('span', '', job.symptom)));
    card.appendChild(row('แจ้งโดย', el('span', '', [data.reporter.name, data.reporter.department].filter(Boolean).join(' · '))));
    card.appendChild(row('แจ้งเมื่อ', el('span', '', shortTime(job.createdAt) + ' · แจ้งมา ' + Core.ageText(job.createdAt, data.now))));
    if (job.notiNo) card.appendChild(row('เลข Noti', el('span', 'mono', Core.formatNoti(job.notiNo))));
    // sap-helper 19: ป้ายสถานะไม่ตรงกับ SAP + คำแนะนำ (แอปไม่เปลี่ยนสถานะให้เอง)
    if (data.sapMismatch) card.appendChild(sapMismatchBox(job, data.sapMismatch));
    // sap-helper 22: คำสั่ง "แจ้งซ่อม SAP" จากมือถือ รอคอมรับ · คอมกรอกแล้วรอคนกด Save
    if (data.sapPhone) card.appendChild(el('p', 'notice', data.sapPhone.message));
    // sap-helper 31: ผลของคอมที่ปิด Noti ใน SAP ให้
    if (data.sapClose) card.appendChild(el('p', 'notice', data.sapClose.message));
    // สั่งซ้ำ (เจ้าของ 9 ธ.ค. 2026): ครั้งก่อนออกจาก SAP โดยไม่ Save · ผ่านหน้าสรุปเหมือนครั้งแรก (sap-helper 25)
    var resend = Boolean(data.sapPhone) && data.sapPhone.state === 'RESEND';
    if (resend) card.appendChild(actionButton('primary wide', 'แจ้งซ่อม SAP อีกครั้ง', function () { showSapSummary(me, job.jobId, self); }));
    // ข้อ 4 (เจ้าของ 11 ธ.ค. 2026): คอมดับหรือปิดโปรแกรมระหว่างรอ Save = แอดมินปลดงานเอง (ตรวจใน SAP ก่อน กัน Noti ซ้ำ)
    if (data.sapPhone && data.sapPhone.canRelease) card.appendChild(releaseSapButton(me, job, nav));
    if (job.sapShortText) card.appendChild(row('ชื่องาน SAP', el('span', '', job.sapShortText)));
    if (job.cancelReason) card.appendChild(row('เหตุผลที่ยกเลิก', el('span', '', job.cancelReason)));
    if (job.closedWithoutNoti) card.appendChild(row('ปิดงาน', el('span', '', 'แก้เสร็จหน้างาน ไม่เปิด Noti')));
    if (job.detail) card.appendChild(el('p', 'notice', job.detail));
    if (data.sentBack) card.appendChild(el('p', 'sent-back', sentBackText(data) + data.sentBack.note));
    main.appendChild(card);
    var follow = followUpCard(me, data, self);
    if (follow) main.appendChild(follow);
    var confirmCard = reporterConfirmCard(me, data, self);
    if (confirmCard) main.appendChild(confirmCard);
    var impact = impactCard(me, data, self);
    if (impact) main.appendChild(impact);

    // รูปก่อนซ่อม (และหลังซ่อมรอบล่าสุดถ้ามี) วางคู่กัน แตะรูปดูเต็มจอ
    var photos = el('section', 'card');
    var after = data.photos.after;
    var afterTitle = job.closedWithoutNoti ? 'รูปหลังแก้' : data.photos.afterRounds > 1 ? 'หลังซ่อม รอบ ' + data.photos.afterRounds : 'รูปหลังซ่อม';
    var pair = el('div', after.length ? 'photo-pair' : '');
    pair.appendChild(photoGroup(job.jobId, 'รูปอาการ', data.photos.before));
    if (after.length) pair.appendChild(photoGroup(job.jobId, afterTitle, after));
    photos.appendChild(pair);
    if (job.repairNote) photos.appendChild(row(job.closedWithoutNoti ? 'แก้อะไรไป' : 'บันทึกของช่าง', el('span', '', job.repairNote)));
    main.appendChild(photos);

    var history = el('section', 'card');
    history.appendChild(el('h2', 'card-title', 'ประวัติ'));
    data.history.forEach(function (h) {
      var item = el('div', 'history');
      var text = (ACTION_LABEL[h.action] || h.action);
      var to = Core.JOB_STATUS_LABEL[h.toStatus];
      // ต่อท้ายสถานะใหม่เฉพาะเมื่อชื่อการกระทำยังไม่บอก (เช่น "เปิด Noti → กำลังซ่อม" "ซ่อมเสร็จ → รอปิดงาน" แต่ไม่ใช่ "ปิดงาน → ปิดงาน")
      var obvious = ['EDIT', 'FOLLOW_UP', 'CONFIRM', 'IMPACT', 'IMPACT_REMOVE', 'ASSESS'].indexOf(h.action) >= 0 || /^SAP_/.test(h.action) || (h.action === 'CREATE' && h.toStatus === 'PENDING_NOTI');
      if (to && !obvious && text.indexOf(to[0]) < 0) text += ' → ' + to[0];
      item.appendChild(el('strong', '', text));
      item.appendChild(el('small', 'muted', shortTime(h.at) + (h.by ? ' · ' + h.by : '')));
      if (h.note) item.appendChild(el('small', '', historyNote(h)));
      history.appendChild(item);
    });
    if (!data.history.length) history.appendChild(el('p', 'muted', 'ยังไม่มีประวัติ'));
    main.appendChild(history);

    // ปุ่มตามโรลและสถานะ (docs/design/UI.md ตารางหน้ารายละเอียดงาน) backend ตรวจสิทธิ์ซ้ำทุกคำสั่ง
    var a = data.actions || {};
    var actions = el('section', 'actions');
    // ปุ่มโทรหาผู้แจ้ง: backend ส่งเบอร์มาเฉพาะหัวหน้ากะ ช่าง และแอดมิน
    if (data.reporter.phone) {
      var call = el('a', 'button-link', 'โทรหาผู้แจ้ง');
      call.href = 'tel:' + data.reporter.phone;
      actions.appendChild(call);
    }
    if (data.edit && data.edit.allowed) {
      actions.appendChild(actionButton('', 'แก้ไข' + (data.edit.hoursLeft ? ' (เหลือ ' + data.edit.hoursLeft + ' ชม.)' : ''),
        function () { showEditJob(me, data, self); }));
    }
    // sap-helper 25: แอดมิน (สวิตช์มือถือเปิด) เปิด Noti ผ่านหน้าสรุป · ระหว่างรอคอมหรือคอมกำลังเปิดเหลือแค่ใส่เลขเอง
    if (a.sapSend || data.sapPhone) {
      if (a.sapSend && !resend) actions.appendChild(actionButton('primary', 'เปิด Noti', function () { showSapSummary(me, job.jobId, self); }));
      if (a.addNoti) actions.appendChild(actionButton('link', 'ใส่เลข Noti เอง (เปิดใน SAP แล้ว)', function () { showNotiForm(me, data, self); }));
    // app-simplify 02: แผนกที่ใช้โปรแกรมบนคอม เปิด Noti ที่คอมกลาง · ใส่เลขเองเป็นทางสำรอง
    } else if (a.addNoti && data.helper) {
      actions.appendChild(el('p', 'notice', 'งานนี้อยู่ในคิวของโปรแกรม "เปิด Noti" บนคอมกลาง'));
      actions.appendChild(actionButton('link', 'ใส่เลข Noti เอง (ใช้เมื่อโปรแกรมบนคอมใช้ไม่ได้)', function () { showNotiForm(me, data, self); }));
    } else if (a.addNoti) {
      actions.appendChild(actionButton('primary', 'เปิด Noti', function () { showNotiForm(me, data, self); }));
    }
    if (a.fixOnSite) actions.appendChild(actionButton('', 'แก้เสร็จหน้างานแล้ว', function () { showFixOnSite(me, data, self); }));
    if (a.repair) actions.appendChild(actionButton('primary', 'แนบรูปหลังซ่อม', function () { showAfterRepair(me, data, self); }));
    if (a.selfFix) actions.appendChild(actionButton('', 'แก้เองแล้ว', function () { showSelfFix(me, data, self); }));
    if (a.close) closeControls(me, data, actions, self);
    if (a.cancel) actions.appendChild(actionButton('danger', 'ยกเลิกงาน', function () { showCancel(me, data, self); }));
    if (actions.childNodes.length) main.appendChild(actions);
  }

  function actionButton(kind, label, onClick) {
    var b = el('button', kind, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  // ปิดงาน (ใบงาน 14): ต้องติ๊ก "ยืนยันว่าซ่อมเสร็จจริง" ก่อน กดโดยไม่ติ๊กขึ้นข้อความเตือน ไม่ปิดปุ่มเป็นสีเทา
  // หลักการปิดงาน (30 ต.ค. 2026): หัวหน้ากะตรวจด้วยวิธีไหนก็ได้ (ไปดูเอง ดูรูป หรือดูที่ผู้แจ้งยืนยัน) และรับผิดชอบคำยืนยัน
  function closeControls(me, data, actions, self) {
    var job = data.job;
    var box = el('div', 'field');
    box.dataset.field = 'checked';
    var label = el('label', 'choice');
    var tick = document.createElement('input');
    tick.type = 'checkbox';
    label.appendChild(tick);
    label.appendChild(el('span', '', 'ยืนยันว่าซ่อมเสร็จจริง'));
    box.appendChild(label);
    var warn = el('small', 'field-error');
    box.appendChild(warn);
    // sap-helper 31: แอดมินรู้ก่อนกดว่าคอมจะปิด Noti ใน SAP ให้
    if (data.closeInSap) box.appendChild(el('small', 'muted', data.closeInSap));
    actions.appendChild(box);
    var close = actionButton('primary', 'ปิดงาน', function () {
      if (!tick.checked) { warn.textContent = 'ติ๊ก "ยืนยันว่าซ่อมเสร็จจริง" ก่อนปิดงาน'; return; }
      warn.textContent = '';
      close.disabled = true;
      close.textContent = 'กำลังปิดงาน…';
      api('closeJob', { jobId: job.jobId, checked: true })
        .then(function (res) {
          if (!res.ok) { warn.textContent = res.error.message; close.disabled = false; close.textContent = 'ปิดงาน'; return; }
          backToList(me, 'close', 'ปิดงาน ' + job.jobId + ' แล้ว' + (res.data.sapClose ? ' · ' + res.data.sapClose.message : ''));
        })
        .catch(function () {
          warn.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          close.disabled = false;
          close.textContent = 'ปิดงาน';
        });
    });
    tick.addEventListener('change', function () { if (tick.checked) warn.textContent = ''; });
    actions.appendChild(close);
    actions.appendChild(actionButton('', 'ส่งกลับให้ช่าง', function () { showSendBack(me, data, self); }));
  }

  // หัวการ์ดงานในหน้าฟอร์ม (เปิด Noti แก้เสร็จหน้างาน ยกเลิก แนบรูปหลังซ่อม ส่งกลับ): ชื่องาน ที่อยู่ ผู้แจ้ง รูปอาการรูปแรก
  function jobSummary(me, data, nav) {
    var job = data.job;
    var card = el('section', 'card');
    var head = el('div', 'job-head');
    head.appendChild(statusBadges(job.status, data.overdue, data.sentBack));
    head.appendChild(el('small', 'muted', job.jobId));
    card.appendChild(head);
    var line = el('div', 'qcard static');
    if (data.photos.before.length) line.appendChild(thumbImage(job.jobId, data.photos.before[0], true));
    var info = el('div', 'qinfo');
    info.appendChild(el('strong', '', job.title));
    info.appendChild(el('small', 'muted', [job.areaName, job.locationDetail, job.notiNo ? 'Noti ' + Core.formatNoti(job.notiNo) : ''].filter(Boolean).join(' · ')));
    info.appendChild(el('small', 'muted', [data.reporter.name, 'แจ้งมา ' + Core.ageText(job.createdAt, data.now)].filter(Boolean).join(' · ')));
    line.appendChild(info);
    card.appendChild(line);
    if (data.sentBack) card.appendChild(el('p', 'sent-back', sentBackText(data) + data.sentBack.note));
    var tools = el('div', 'toolbar');
    if (data.reporter.phone) {
      var call = el('a', 'button-link small', 'โทรหาผู้แจ้ง');
      call.href = 'tel:' + data.reporter.phone;
      tools.appendChild(call);
    }
    var more = el('button', 'small', 'ดูรายละเอียด');
    more.type = 'button';
    more.addEventListener('click', function () { showJob(me, job.jobId, nav); });
    tools.appendChild(more);
    card.appendChild(tools);
    return card;
  }

  // ---------- แก้งาน (ใบงาน 09) ----------

  function showEditJob(me, data, nav) {
    loading('แก้ไขงาน');
    api('reportOptions')
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        var job = data.job;
        var options = res.data;
        options.sap = readCatalog(options.catalog);
        if (options.sap) {
          options.locations = options.sap.locations;
          options.equipment = options.sap.equipment;
        }
        // พื้นที่และอาการเดิมที่ปิดใช้ไปแล้วต้องมีปุ่มให้เลือกค้างไว้ (backend ยอมรับค่าเดิมของงาน)
        var hasArea = options.areas.some(function (a) { return a.code === job.areaCode; });
        if (job.areaCode && job.areaCode !== Core.OTHER && !hasArea) options.areas = options.areas.concat([{ code: job.areaCode, name: job.areaName }]);
        var hasSymptom = options.symptoms.some(function (x) { return x.code === job.symptomCode; });
        if (job.symptomCode && job.symptomCode !== Core.OTHER && !hasSymptom) options.symptoms = options.symptoms.concat([{ code: job.symptomCode, label: job.symptom }]);
        var state = {
          asset: job.asset, symptomCode: job.symptomCode, symptomOther: job.symptomOther,
          areaCode: job.areaCode, areaOther: job.areaOther, locationDetail: job.locationDetail, detail: job.detail,
        };
        if (options.sap) {
          state.equipmentId = job.equipmentId;
          state.assetTyping = !job.equipmentId || job.equipmentId === Core.NOT_MACHINE;
          state.browse = Core.locationParentIn(options.sap.locations, job.areaCode);
        }
        renderEditJob(me, data, options, state, nav);
      })
      .catch(function () { showError('โหลดหน้าแก้ไขไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  function renderEditJob(me, data, options, state, nav, fields) {
    var job = data.job;
    var main = screen('แก้ไขงาน');
    backButton(main, nav);
    var rerender = function () { renderEditJob(me, data, options, state, nav); };
    var nothing = function () {};
    var check = function () {
      var r = Core.validateJob(state, options);
      delete r.fields.photos;
      r.ok = Object.keys(r.fields).length === 0;
      return r;
    };
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'แก้ไข ' + job.jobId));
    form.appendChild(el('p', 'muted', 'แก้รูปไม่ได้ ถ้ารูปผิด ให้หัวหน้ากะยกเลิกงาน (แจ้งผิด) แล้วแจ้งใหม่'));
    var title = el('p', 'notice');
    var showTitle = function () { title.textContent = 'ชื่องาน: ' + (check().value.title || '-'); };
    if (options.sap) {
      locationPicker(group(form, 'area', 'ตำแหน่ง *'), options.sap, state, {
        oldAreaName: job.areaName,
        onChange: function () {
          var still = Core.equipmentAt(options.sap.equipment, state.areaCode).some(function (e) { return e.id === state.equipmentId; });
          if (state.equipmentId && state.equipmentId !== Core.NOT_MACHINE && !still) {
            state.equipmentId = '';
            state.asset = '';
          }
          rerender();
        },
      });
    } else {
      var asset = textField(form, nothing, state, 'asset', 'asset', 'อะไรเสีย', 'เช่น ปั๊มน้ำ สายพาน', showTitle);
      suggestions(asset, options.assetSuggestions || []);
    }
    if (options.sap) {
      equipmentPicker(group(form, 'asset', 'อะไรเสีย *'), options.sap, state,
        { typing: true, suggestions: options.assetSuggestions || [], onChange: showTitle });
    }
    var symptoms = group(form, 'symptom', 'เกิดอะไรขึ้น *');
    chips(symptoms, options.symptoms.map(function (x) { return { code: x.code, text: x.label }; }), state.symptomCode,
      function (code) { state.symptomCode = code; rerender(); });
    if (state.symptomCode === Core.OTHER) {
      textField(form, nothing, state, 'symptomOther', 'symptomOther', 'พิมพ์อาการ', 'เช่น มีกลิ่นไหม้', showTitle);
    }
    form.appendChild(title);
    showTitle();
    if (!options.sap) {
      var areas = group(form, 'area', 'พื้นที่ *');
      chips(areas, options.areas.map(function (a) { return { code: a.code, text: a.name }; }), state.areaCode,
        function (code) { state.areaCode = code; rerender(); });
      if (state.areaCode === Core.OTHER) textField(form, nothing, state, 'areaOther', 'areaOther', 'พิมพ์ชื่อพื้นที่', 'เช่น โรงซ่อมบำรุง');
    }
    var spot = textField(form, nothing, state, 'locationDetail', 'locationDetail', 'ตรงไหน', 'เช่น ชั้น 2 ข้างลิฟต์');
    suggestions(spot, (options.locationSuggestions || {})[state.areaCode] || []);
    // ไม่มีช่องรายละเอียดเพิ่มเติมแล้ว (20 พ.ย. 2026) · state.detail ส่งค่าเดิมกลับไป รายละเอียดของงานเก่าไม่หาย
    var formError = el('p', 'error hidden');
    form.appendChild(formError);
    var tools = el('div', 'toolbar');
    tools.appendChild(actionButton('', 'ยกเลิก', function () { nav.go(); }));
    var save = el('button', 'primary', 'บันทึก');
    save.type = 'submit';
    tools.appendChild(save);
    form.appendChild(tools);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var result = check();
      showFieldErrors(form, result.fields);
      if (!result.ok) return;
      save.disabled = true;
      save.textContent = 'กำลังบันทึก…';
      formError.classList.add('hidden');
      api('editJob', Object.assign({ jobId: job.jobId }, state, { equipmentId: options.sap ? state.equipmentId || '' : undefined }))
        .then(function (res) {
          if (res.ok) return nav.go(res.data.changed ? 'บันทึกการแก้ไขแล้ว' : 'ไม่มีอะไรเปลี่ยน');
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          formError.textContent = res.error.message;
          formError.classList.remove('hidden');
          save.disabled = false;
          save.textContent = 'บันทึก';
        })
        .catch(function () {
          formError.textContent = 'บันทึกไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          formError.classList.remove('hidden');
          save.disabled = false;
          save.textContent = 'บันทึก';
        });
    });
    main.appendChild(form);
    if (fields) showFieldErrors(form, fields);
  }

  // ---------- หน้าสรุปก่อนส่งเข้า SAP (sap-helper 25) ----------

  // ทุกช่องที่จะลง SAP + คำถามที่เดิมถามในกล่องบนคอม · แก้ได้แค่ชื่องานหลังรหัส ช่องอื่นแก้ที่ต้นทาง (แก้ไขงาน · ประเมิน)
  // answers = คำตอบที่เลือกไว้ก่อนไปหน้าแก้ไขหรือประเมิน กลับมาแล้วไม่หาย
  function showSapSummary(me, jobId, nav, notice, answers) {
    loading('ตรวจก่อนส่งเข้า SAP');
    api('sapPreview', { jobId: jobId })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        renderSapSummary(me, res.data, nav, notice, answers || {});
      })
      .catch(function () { showError('โหลดหน้าสรุปไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  function renderSapSummary(me, data, nav, notice, kept) {
    var main = screen('ตรวจก่อนส่งเข้า SAP');
    backButton(main, nav);
    if (notice) main.appendChild(el('p', 'success', notice));
    var keep = function (key) { return kept[key] === undefined ? data[key] : kept[key]; };
    var answers = {
      notiType: keep('notiType'), breakdown: keep('breakdown'), leakType: keep('leakType'),
      shortTail: kept.shortTail === undefined ? data.shortText.tail : kept.shortTail,
    };
    var form = el('form', 'card');
    form.noValidate = true;
    var head = el('div', 'job-head');
    head.appendChild(el('strong', '', data.title));
    head.appendChild(el('small', 'muted', data.jobId));
    form.appendChild(head);

    var prefix = el('span', 'mono', '');
    var showPrefix = function () {
      var picked = data.notiTypes.filter(function (t) { return t.code === answers.notiType; })
        .concat(data.leakTypes.filter(function (t) { return t.code === answers.leakType; }))[0];
      prefix.textContent = picked ? picked.prefix : data.shortText.prefix;
    };
    if (data.notiTypes.length) {
      var typeBody = group(form, 'notiType', 'ประเภท Noti *');
      typeBody.appendChild(chipGroup(data.notiTypes.map(function (t) { return t.code; }), { AR: 'AR ซ่อมทั่วไป', BM: 'BM เครื่องเสีย' }, answers.notiType, function (code) {
        answers.notiType = code;
        stopBox.classList.toggle('hidden', code !== 'BM');
        showPrefix();
      }));
      var stopBody = group(form, 'breakdown', 'เครื่องหยุดไหม *');
      var stopBox = stopBody.parentNode;
      stopBox.classList.toggle('hidden', answers.notiType !== 'BM');
      stopBody.appendChild(chipGroup(['YES', 'NO'], { YES: 'หยุด', NO: 'ไม่หยุด' },
        answers.breakdown === true ? 'YES' : answers.breakdown === false ? 'NO' : '', function (code) { answers.breakdown = code === 'YES'; }));
    }
    if (data.leakTypes.length) {
      var leakLabels = {};
      data.leakTypes.forEach(function (t) { leakLabels[t.code] = t.label; });
      group(form, 'leakType', 'รั่วอะไร *').appendChild(chipGroup(Object.keys(leakLabels), leakLabels, answers.leakType, function (code) {
        answers.leakType = code;
        showPrefix();
      }));
    }

    // ชื่องาน: รหัสระบบเป็นคนใส่ แก้ได้เฉพาะส่วนท้าย
    var name = field(form, 'shortTail', 'ชื่องาน SAP (แก้ได้เฉพาะหลังรหัส)', input('text', ''));
    name.maxLength = data.shortText.max;
    name.value = answers.shortTail;
    var line = el('div', 'prefixed');
    name.parentNode.insertBefore(line, name);
    line.appendChild(prefix);
    line.appendChild(name);
    showPrefix();
    var counter = el('small', 'hint', '');
    var count = function () {
      counter.textContent = name.value.length + '/' + data.shortText.max + ' ตัวอักษร' + (data.shortText.typed ? ' · อาการพิมพ์เอง ตรวจชื่องานก่อนส่ง' : '');
    };
    line.parentNode.insertBefore(counter, line.nextSibling);
    name.addEventListener('input', function () { answers.shortTail = name.value; count(); });
    count();

    // ไปแก้ที่ต้นทางแล้วกลับมาหน้านี้ · แก้ข้อมูลงาน = ร่างชื่องานใหม่ · ประเมิน = ชื่องานที่พิมพ์ไว้ยังอยู่
    var leaveTo = function (open, keepName) {
      var back = Object.assign({}, answers);
      if (!keepName || back.shortTail === data.shortText.tail) delete back.shortTail;
      var here = { label: '‹ ตรวจก่อนส่งเข้า SAP', go: function (n) { showSapSummary(me, data.jobId, nav, n, back); } };
      loading('ตรวจก่อนส่งเข้า SAP');
      api('jobDetail', { jobId: data.jobId })
        .then(function (res) {
          if (!res.ok) return showError(res.error.message);
          open(me, res.data, here);
        })
        .catch(function () { showError('โหลดงานไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
    };

    data.rows.forEach(function (r) {
      form.appendChild(row(r.label, el('span', '', r.value)));
      if (r.key === 'PRIORITY' && data.assessNote) form.appendChild(el('p', 'notice', data.assessNote));
    });
    var tools = el('div', 'toolbar');
    var unassessed = Boolean(data.assessNote) || data.reasons.some(function (r) { return r.key === 'ASSESS'; });
    if (data.assess) tools.appendChild(actionButton('small', unassessed ? 'ประเมิน' : 'แก้ผลประเมิน', function () { leaveTo(openAssess, true); }));
    if (data.edit) tools.appendChild(actionButton('small', 'แก้ไขงาน', function () { leaveTo(showEditJob, false); }));
    if (tools.childNodes.length) form.appendChild(tools);

    if (!data.ready) {
      var why = el('div', 'notice');
      why.appendChild(el('strong', '', 'ยังส่งเข้า SAP ไม่ได้'));
      data.reasons.forEach(function (r) { why.appendChild(el('div', '', '• ' + r.text)); });
      form.appendChild(why);
    }
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var send = el('button', 'primary', 'ยืนยันส่งเข้า SAP');
    send.type = 'submit';
    send.disabled = !data.ready;
    form.appendChild(send);
    form.appendChild(el('small', 'muted', 'ยืนยันแล้ว คอมที่ล็อกอิน SAP ด้วย User ของคุณกรอกให้ แล้วคุณกด Enter และ Save ที่คอม'));
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var check = Core.validateSapConfirm(answers, data);
      showFieldErrors(form, check.fields);
      // ปุ่มอยู่ล่างสุด คำถามอยู่บนสุด: เลื่อนไปหาข้อที่ยังไม่ตอบ ไม่งั้นดูเหมือนกดแล้วไม่เกิดอะไร
      if (!check.ok) return form.querySelector('.invalid').scrollIntoView({ block: 'center' });
      sheetSubmit(send, 'กำลังส่ง…', error, function () { return api('sapConfirm', Object.assign({ jobId: data.jobId }, answers)); },
        function () { nav.go('ยืนยันส่งเข้า SAP แล้ว · รอคอมรับงาน'); });
    });
    main.appendChild(form);
  }

  // ---------- เปิด Noti (ใบงาน 10) ----------

  // เปิดฟอร์มกรอกเลข Noti จากคิว (โหลดรายละเอียดงานก่อน) ถ้างานนี้กรอกไม่ได้แล้ว แสดงรายละเอียดแทน
  function openNotiForm(me, jobId, nav, notice) {
    loading('กรอกเลข Noti');
    api('jobDetail', { jobId: jobId })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        // sap-helper 25: แอดมินที่ส่งเข้า SAP จากมือถือได้ ไปหน้ารายละเอียด (ปุ่มเปิด Noti = หน้าสรุป · ใส่เลขเองเป็นทางสำรอง)
        if (res.data.noti && !res.data.actions.sapSend) showNotiForm(me, res.data, nav, notice);
        else renderJob(me, res.data, nav, notice);
      })
      .catch(function () { showError('โหลดงานไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  // values = { notiNo, sapShortText } ค่าที่กรอกไว้ (กลับมาแก้จากหน้ายืนยันแล้วไม่หาย)
  function showNotiForm(me, data, nav, notice, values, fields) {
    var job = data.job;
    var noti = data.noti;
    if (!values) values = { notiNo: '', sapShortText: noti.sapDefault };
    var main = screen('กรอกเลข Noti');
    backButton(main, nav);
    if (notice) main.appendChild(el('p', 'success', notice));
    // ปุ่มแก้เสร็จหน้างานและยกเลิกจากหน้านี้ ทำเสร็จแล้วไปงานถัดไปในคิว
    var self = { label: '‹ กรอกเลข Noti', queue: 'noti', go: function (n) { showNotiForm(me, data, nav, n, values); } };
    main.appendChild(jobSummary(me, data, self));
    var form = el('form', 'card');
    form.noValidate = true;
    var number = field(form, 'notiNo', 'เลข Noti (' + noti.digits + ' หลัก)', input('text', ''));
    number.inputMode = 'numeric';
    number.autocomplete = 'off';
    number.className = 'mono big-input';
    number.value = values.notiNo;
    limitNotiInput(number, noti.digits);
    number.addEventListener('input', function () { values.notiNo = number.value; });
    var sap = field(form, 'sapShortText', 'ชื่องาน SAP (เติมให้แล้ว แก้ได้)', input('text', ''));
    sap.maxLength = noti.sapMax;
    sap.value = values.sapShortText;
    var counter = el('small', 'hint', '');
    var count = function () { counter.textContent = sap.value.length + '/' + noti.sapMax + ' ตัวอักษร'; };
    sap.addEventListener('input', function () {
      values.sapShortText = sap.value;
      count();
    });
    sap.parentNode.insertBefore(counter, sap.nextSibling);
    count();
    var formError = el('p', 'error hidden');
    form.appendChild(formError);
    var next = el('button', 'primary', 'ถัดไป');
    next.type = 'submit';
    form.appendChild(next);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var result = Core.validateNoti(values, { NOTI_DIGITS: noti.digits, SAP_SHORTTEXT_MAX: noti.sapMax });
      showFieldErrors(form, result.fields);
      if (!result.ok) return;
      showNotiConfirm(me, data, nav, result.value, values);
    });
    main.appendChild(form);
    if (fields) showFieldErrors(form, fields);

    var others = el('section', 'actions');
    if (data.actions.fixOnSite) others.appendChild(actionButton('', 'แก้เสร็จหน้างานแล้ว', function () { showFixOnSite(me, data, self); }));
    if (data.actions.cancel) others.appendChild(actionButton('danger', 'ยกเลิกงานนี้', function () { showCancel(me, data, self); }));
    if (others.childNodes.length) main.appendChild(others);
  }

  // หน้ายืนยันเลข Noti ตัวใหญ่ แบ่งทีละ 4 หลัก ให้เทียบกับหน้าจอ SAP ก่อนบันทึก
  // formValues = ค่าในหน้ากรอก (กดกลับไปแก้แล้วไม่หาย)
  function showNotiConfirm(me, data, nav, values, formValues) {
    var job = data.job;
    var main = screen('ยืนยันเลข Noti');
    var card = el('section', 'card done');
    card.appendChild(el('h1', '', 'ยืนยันเลข Noti'));
    card.appendChild(el('p', 'muted', 'เทียบกับหน้าจอ SAP ให้ตรงกัน'));
    card.appendChild(el('p', 'noti-big', Core.formatNoti(values.notiNo)));
    card.appendChild(el('p', '', values.sapShortText));
    card.appendChild(el('p', 'muted', job.jobId + ' · ' + job.title));
    var error = el('p', 'error hidden');
    var save = actionButton('primary', 'บันทึก แล้วไปงานถัดไป', function () {
      save.disabled = true;
      save.textContent = 'กำลังบันทึก…';
      error.classList.add('hidden');
      api('addNoti', { jobId: job.jobId, notiNo: values.notiNo, sapShortText: values.sapShortText })
        .then(function (res) {
          if (res.ok) return goToNextNoti(me, 'บันทึก Noti ' + Core.formatNoti(values.notiNo) + ' ของ ' + job.jobId + ' แล้ว');
          if (res.error.details && res.error.details.fields) return showNotiForm(me, data, nav, null, formValues, res.error.details.fields);
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          save.disabled = false;
          save.textContent = 'บันทึก แล้วไปงานถัดไป';
        })
        .catch(function () {
          error.textContent = 'บันทึกไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          error.classList.remove('hidden');
          save.disabled = false;
          save.textContent = 'บันทึก แล้วไปงานถัดไป';
        });
    });
    card.appendChild(save);
    card.appendChild(actionButton('', 'กลับไปแก้', function () { showNotiForm(me, data, nav, null, formValues); }));
    card.appendChild(error);
    main.appendChild(card);
  }

  // หลังบันทึก ไปงานถัดไปในคิวรอเปิด Noti ทันที (เก่าสุดก่อน) ไม่มีงานเหลือแสดงคิวว่าง
  function goToNextNoti(me, notice) {
    if (todoReplaces(me, 'noti')) return goToNextTodoNoti(me, notice);
    loading('รอเปิด Noti');
    var queueNav = { label: '‹ รอเปิด Noti', go: function (n) { showQueue(me, 'noti', n); } };
    api('listJobs', { view: 'noti' })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        if (!res.data.jobs.length) return renderQueue(me, 'noti', res.data, notice + ' · ไม่มีงานรอเปิด Noti แล้ว');
        openNotiForm(me, res.data.jobs[0].jobId, queueNav, notice + ' · งานถัดไป');
      })
      .catch(function () { showError('โหลดคิวไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  // งานที่ต้องทำ: ไปงานถัดไปในกลุ่มรอเปิด Noti ที่ใส่เลขได้ · ไม่มีแล้ว (หรือแผนกใช้โปรแกรมบนคอม) กลับหน้างานที่ต้องทำ
  function goToNextTodoNoti(me, notice) {
    loading('งานที่ต้องทำ');
    var nav = { label: '‹ งานที่ต้องทำ', go: function (n) { showTodo(me, n); } };
    api('todo')
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        var noti = res.data.groups.filter(function (g) { return g.code === 'noti'; })[0];
        var next = noti && noti.jobs.filter(function (j) { return j.notiReady; })[0];
        if (next) return openNotiForm(me, next.jobId, nav, notice + ' · งานถัดไป');
        renderTodo(me, res.data, notice);
      })
      .catch(function () { showError('โหลดงานที่ต้องทำไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  // ทำเสร็จแล้วกลับไปไหน: มาจากฟอร์มเปิด Noti (คิว) ไปงานถัดไป · มาจากรายละเอียดงานกลับไปหน้ารายละเอียด
  function afterDone(me, nav, notice) {
    if (nav && nav.queue === 'noti') return goToNextNoti(me, notice);
    if (nav) return nav.go(notice);
    showStatus(me, notice);
  }

  // ---------- ยกเลิกงาน (ใบงาน 11) ----------

  function showCancel(me, data, nav) {
    var job = data.job;
    var reasons = data.actions.cancelReasons || [];
    var main = screen('ยกเลิกงาน');
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'ยกเลิกงาน'));
    var box = el('fieldset', 'field');
    box.dataset.field = 'reason';
    box.appendChild(el('legend', '', 'เหตุผล *'));
    reasons.forEach(function (code) {
      var option = el('label', 'choice');
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'reason';
      radio.value = code;
      option.appendChild(radio);
      option.appendChild(el('span', '', Core.CANCEL_REASON[code]));
      box.appendChild(option);
    });
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);
    var ref = field(form, 'refJobId', 'เลขงานที่ซ้ำ', input('text', 'เช่น R-2610-009'));
    ref.autocapitalize = 'characters';
    var refBox = ref.parentNode;
    refBox.classList.add('hidden');
    var noteValue = '';
    var note = textArea(form, 'note', 'หมายเหตุ (ไม่บังคับ)', 'เช่น แจ้งซ้ำกับกะเช้า', '', function (text) { noteValue = text; });
    var noteLabel = note.parentNode.querySelector('label');
    if (data.actions.fixOnSite) form.appendChild(el('p', 'notice', 'ถ้าแก้เสร็จหน้างานแล้ว ไม่ต้องยกเลิก ใช้ปุ่ม "แก้เสร็จหน้างานแล้ว" แทน'));
    box.addEventListener('change', function () {
      var picked = form.querySelector('input[name="reason"]:checked');
      var code = picked ? picked.value : '';
      refBox.classList.toggle('hidden', code !== 'DUPLICATE');
      noteLabel.textContent = code === 'OTHER' ? 'เหตุผล *' : 'หมายเหตุ (ไม่บังคับ)';
    });
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'danger', 'ยกเลิกงาน');
    submit.type = 'submit';
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var picked = form.querySelector('input[name="reason"]:checked');
      var payload = { jobId: job.jobId, reason: picked ? picked.value : '', refJobId: ref.value.trim().toUpperCase(), note: noteValue.trim() };
      var fields = {};
      if (!payload.reason) fields.reason = 'กรุณาเลือกเหตุผล';
      if (payload.reason === 'DUPLICATE' && !payload.refJobId) fields.refJobId = 'กรุณาใส่เลขงานที่ซ้ำ';
      if (payload.reason === 'OTHER' && !payload.note) fields.note = 'กรุณาบอกเหตุผล';
      showFieldErrors(form, fields);
      if (Object.keys(fields).length) return;
      if (!window.confirm('ยกเลิกงาน ' + job.jobId + '? ยกเลิกแล้วเปลี่ยนกลับไม่ได้')) return;
      submit.disabled = true;
      submit.textContent = 'กำลังยกเลิก…';
      error.classList.add('hidden');
      api('cancelJob', payload)
        .then(function (res) {
          if (res.ok) return afterDone(me, nav, 'ยกเลิกงาน ' + job.jobId + ' แล้ว');
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'ยกเลิกงาน';
        })
        .catch(function () {
          error.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'ยกเลิกงาน';
        });
    });
    main.appendChild(form);
  }

  // ---------- รูปหลังแก้/หลังซ่อม (ใบงาน 11 แก้เสร็จหน้างาน · ใบงาน 13 แนบรูปหลังซ่อม) ----------

  // ฟอร์มรูป + บันทึก ใช้ร่วมกัน 2 หน้า opts: title, photoLabel, noteLabel, notePlaceholder, notice, button, action, done(res)
  // state เก็บในหน่วยความจำ ถ้าส่งไม่สำเร็จ รูปและบันทึกยังอยู่ กดส่งซ้ำได้
  function showRepairForm(me, data, nav, opts, state) {
    state = state || { photos: [], note: '' };
    var job = data.job;
    var main = screen(opts.title);
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', opts.title));
    photoField(form, state, { label: opts.photoLabel, rerender: function () { showRepairForm(me, data, nav, opts, state); } });
    var note = textArea(form, 'note', opts.noteLabel, opts.notePlaceholder, state.note, function (text) { state.note = text; });
    // ปุ่มลัด (ใบงาน 30): แตะแล้วคำเข้าช่องบันทึก พิมพ์ต่อได้ · ปุ่มที่ต้องพิมพ์ต่อ (เช่น เปลี่ยนอะไหล่) ส่งเปล่า ๆ ไม่ได้
    if (data.repairPicks && data.repairPicks.length) {
      var picks = el('div', 'chips picks');
      data.repairPicks.forEach(function (p) {
        var chip = el('button', 'chip', p.label);
        chip.type = 'button';
        chip.addEventListener('click', function () {
          var current = note.value.trim();
          note.value = (current ? current + ' · ' : '') + p.label + ' ';
          state.note = note.value;
          note.focus();
        });
        picks.appendChild(chip);
      });
      note.parentNode.insertBefore(picks, note);
    }
    if (opts.notice) form.appendChild(el('p', 'notice', opts.notice));
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'primary', opts.button);
    submit.type = 'submit';
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var check = Core.validateAfterRepair(state, opts.noteMissing, data.repairPicks);
      showFieldErrors(form, check.fields);
      if (!check.ok) return;
      submit.disabled = true;
      submit.textContent = 'กำลังส่ง…';
      error.classList.add('hidden');
      api(opts.action, { jobId: job.jobId, photos: state.photos, note: check.value.note })
        .then(function (res) {
          if (res.ok) return opts.done(res);
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = opts.button;
        })
        .catch(function () {
          error.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกด "' + opts.button + '" อีกครั้ง รูปและบันทึกยังอยู่ครบ';
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = opts.button;
        });
    });
    main.appendChild(form);
  }

  // ---------- ผลกระทบและการประเมิน (ใบงาน 27) ----------

  var LEVEL_KIND = { URGENT: 'err', HIGH: 'warn', NORMAL: 'info', LOW: 'off' };

  function impactCard(me, data, self) {
    var info = data.impact;
    if (!info || (!info.impacts.length && !info.none && !info.canAdd.length)) return null;
    var card = el('section', 'card');
    var head = el('div', 'job-head');
    head.appendChild(el('h2', 'card-title', 'ผลกระทบ'));
    if (info.level) head.appendChild(badge(Core.LEVEL[info.level], LEVEL_KIND[info.level]));
    card.appendChild(head);
    if (info.none) card.appendChild(el('p', 'muted', Core.IMPACT_NONE_LABEL));
    // ด้านที่ติ๊กไว้ · หัวหน้ากะและหัวหน้าแผนกของงานเอาด้านที่เกินจริงออกได้ (แก้ 4 พ.ย. 2026)
    if (info.impacts.length) {
      var ticked = el('div', 'chips');
      info.impacts.forEach(function (i) {
        ticked.appendChild(badge(i.label, 'info'));
        if (!i.canRemove) return;
        var remove = el('button', 'link', 'เอาออก');
        remove.type = 'button';
        remove.addEventListener('click', function () {
          if (!window.confirm('เอา "' + i.label + '" ออกจากงานนี้? ระบบเก็บประวัติว่าคุณเป็นคนเอาออก')) return;
          remove.disabled = true;
          api('removeImpact', { jobId: data.job.jobId, impact: i.code })
            .then(function (res) {
              if (res.ok) return self.go('เอา' + i.label + 'ออกแล้ว');
              remove.disabled = false;
              window.alert(res.error.message);
            })
            .catch(function () { remove.disabled = false; window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง'); });
        });
        ticked.appendChild(remove);
      });
      card.appendChild(ticked);
    }
    // ผลประเมิน: หัวหน้าแผนก (การผลิตหรือ NCP) · จป (ความปลอดภัย) · ระดับของงาน = ระดับที่ด่วนกว่า
    // app-simplify 01: ผู้ใช้ประเมินได้ทั้งสองช่อง = ปุ่มเดียวเปิดหน้าสองช่อง (กดบันทึกครั้งเดียว) · ผลที่ประเมินแทนบอกว่าแทน
    var list = info.assessments || [];
    var both = list.length === 2 && list.every(function (a) { return a.canAssess; });
    list.forEach(function (a) {
      var item = el('div', 'history');
      var top = el('div', 'job-head');
      top.appendChild(el('strong', '', 'ประเมินโดย' + a.label));
      // จป: ป้ายเป็นระดับอันตราย ใต้ป้ายบอกว่านับเป็นความเร่งด่วนอะไร (sap-helper 09) · แถวเก่าเป็นระดับความเร่งด่วน
      var label = a.hazard ? Core.HAZARD[a.hazard] : Core.LEVEL[a.level];
      top.appendChild(a.level ? badge(label, LEVEL_KIND[a.level]) : badge('รอประเมิน', 'info'));
      item.appendChild(top);
      if (a.hazard) {
        item.appendChild(el('small', 'muted', 'นับเป็น ' + Core.LEVEL[a.level] + foundFromText(a.foundFrom)));
      }
      if (a.note) item.appendChild(el('small', '', a.note));
      if (a.by) item.appendChild(el('small', 'muted', a.by + (a.proxy ? ' · ประเมินแทน ' + a.label : '') + ' · ' + shortTime(a.at)));
      if (a.canAssess && !both) {
        item.appendChild(actionButton(a.level ? 'small' : 'primary small', a.level ? 'เปลี่ยนระดับ' : 'ประเมิน',
          function () { openAssess(me, data, self); }));
      }
      card.appendChild(item);
    });
    if (both) {
      var done = list.every(function (a) { return a.level; });
      card.appendChild(actionButton(done ? 'small' : 'primary small', done ? 'เปลี่ยนระดับ' : 'ประเมิน',
        function () { openAssess(me, data, self); }));
    }
    if (info.deadline) {
      card.appendChild(el('small', info.late ? 'field-error' : 'muted', 'ต้องแก้ภายใน ' + shortTime(info.deadline) + (info.late ? ' (เลยกำหนดแล้ว)' : '')));
    }
    // sap-helper 10: ประเมินครบก่อนเปิด Noti · ยังไม่ครบ = ไม่มีปุ่มเปิด Noti จึงบอกว่ารอใคร
    // sap-helper 25: ทางมือถือไม่รอประเมินครบ (หน้าสรุปบอกเอง) ข้อความนี้จะขัดกับปุ่มเปิด Noti
    var gateNote = !(data.actions || {}).sapSend;
    if (gateNote && data.notiGate && data.notiGate.error) card.appendChild(el('p', 'field-error', data.notiGate.error));
    else if (gateNote && data.notiGate) card.appendChild(el('p', data.notiGate.ready ? 'muted' : 'notice', data.notiGate.message));
    // app-simplify 02: สถานะการประเมิน (ประเมินครบแล้ว · รอใคร) เมื่อกติกาประเมินก่อนเปิด Noti ยังไม่ใช้กับงานนี้
    else if (gateNote && data.assessState) card.appendChild(el('p', data.assessState.done ? 'muted' : 'notice', data.assessState.message));
    if (info.canAdd.length) {
      var add = el('div', 'chips');
      info.canAdd.forEach(function (code) {
        var chip = el('button', 'chip', '+ ' + Core.IMPACT[code]);
        chip.type = 'button';
        chip.addEventListener('click', function () {
          if (!window.confirm('ติ๊กเพิ่มว่างานนี้กระทบ' + Core.IMPACT[code] + '?')) return;
          chip.disabled = true;
          api('addImpact', { jobId: data.job.jobId, impact: code })
            .then(function (res) {
              if (res.ok) return self.go('ติ๊กผลกระทบ' + Core.IMPACT[code] + 'แล้ว รอประเมิน');
              chip.disabled = false;
              window.alert(res.error.message);
            })
            .catch(function () { chip.disabled = false; window.alert('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง'); });
        });
        add.appendChild(chip);
      });
      card.appendChild(el('small', 'muted', 'ติ๊กผลกระทบเพิ่ม'));
      card.appendChild(add);
    }
    return card;
  }

  // เปิดฟอร์มประเมินตามสิทธิ์ของผู้ใช้: ประเมินได้ทั้งสองช่อง = หน้าสองช่อง · ช่องเดียว = ฟอร์มของช่องนั้น
  function openAssess(me, data, nav) {
    var mine = data.impact.assessments.filter(function (a) { return a.canAssess; });
    if (mine.length > 1) return showBothAssess(me, data, nav);
    if (!mine.length) return nav.go();
    (mine[0].code === 'SAFETY' ? showHazardAssess : showAssess)(me, data, mine[0], nav);
  }

  // ฟอร์มประเมินความเร่งด่วนในฐานะหัวหน้าแผนก: 4 ระดับ + หมายเหตุ (ไม่บังคับ) · จป ใช้ showHazardAssess (sap-helper 09)
  // impact = แถวผลประเมิน { code: DEPT, label, level, note } จาก data.impact.assessments
  function showAssess(me, data, impact, nav) {
    var main = screen('ประเมินผลกระทบ');
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'ประเมินความเร่งด่วน (' + Core.assessorLabel('DEPT', impact.assessAs) + ')'));
    var sides = (data.impact.impacts || []).map(function (i) { return i.label; }).join(', ');
    if (sides) form.appendChild(el('p', 'muted', 'งานนี้กระทบ: ' + sides));
    proxyNotice(form, [impact]);
    var box = el('fieldset', 'field');
    box.dataset.field = 'level';
    box.appendChild(el('legend', '', 'ความเร่งด่วน *'));
    Core.LEVEL_ORDER.forEach(function (code) {
      var option = el('label', 'choice');
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'level';
      radio.value = code;
      radio.checked = impact.level === code;
      option.appendChild(radio);
      option.appendChild(el('span', '', Core.LEVEL[code]));
      box.appendChild(option);
    });
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);
    var note = impact.note || '';
    textArea(form, 'note', 'กระทบอะไร (ไม่บังคับ)', 'เช่น พื้นลื่นทางเดินหลัก ให้กั้นพื้นที่ก่อน', note, function (t) { note = t; });
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'primary', 'บันทึกการประเมิน');
    submit.type = 'submit';
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var picked = form.querySelector('input[name="level"]:checked');
      var fields = picked ? {} : { level: 'กรุณาเลือกระดับความเร่งด่วน' };
      showFieldErrors(form, fields);
      if (!picked) return;
      submit.disabled = true;
      submit.textContent = 'กำลังบันทึก…';
      api('assessImpact', { jobId: data.job.jobId, assessor: impact.code, level: picked.value, note: note.trim() })
        .then(function (res) {
          if (res.ok) return nav.go('บันทึกการประเมินแล้ว: ' + Core.LEVEL[picked.value]);
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'บันทึกการประเมิน';
        })
        .catch(function () {
          error.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'บันทึกการประเมิน';
        });
    });
    main.appendChild(form);
  }

  // sap-helper 09: จป ประเมินระดับอันตราย 5 ระดับ (คำอธิบายใต้แต่ละระดับ + นับเป็นความเร่งด่วนอะไร) + พบจาก (งานทั่วไปเป็นค่าเริ่มต้น)
  // ไม่อันตราย = ระบบเอาผลกระทบความปลอดภัยออกจากงาน (ถามยืนยันก่อน) · impact = แถวผลประเมิน { code: SAFETY, hazard, foundFrom, note }
  function showHazardAssess(me, data, impact, nav) {
    var main = screen('ประเมินระดับอันตราย');
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'ประเมินระดับอันตราย (' + Core.assessorLabel('SAFETY', impact.assessAs) + ')'));
    proxyNotice(form, [impact]);
    // ระดับเป็นปุ่มแถวเดียวแบบเดียวกับพบจาก (เจ้าของบอกการ์ดใหญ่ไป ใช้ยาก) · ใต้ปุ่มบอกว่าระดับที่เลือกนับเป็นอะไร
    var levels = data.impact.hazardLevels;
    var hazard = impact.hazard || '';
    var hazardHint = function () {
      if (!hazard) return 'เลือก 1 ระดับ';
      return hazard === Core.HAZARD_NONE ? 'ไม่อันตราย: เอาผลกระทบความปลอดภัยออกจากงาน' : 'นับเป็น ' + Core.LEVEL[levels[hazard]];
    };
    var hint = el('span', 'hint', hazardHint());
    var box = el('div', 'field');
    box.dataset.field = 'hazard';
    box.appendChild(el('label', '', 'ระดับอันตราย *'));
    box.appendChild(chipGroup(Core.HAZARD_ORDER, Core.HAZARD, hazard, function (code) {
      hazard = code;
      hint.textContent = hazardHint();
    }));
    box.appendChild(hint);
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);

    var found = impact.foundFrom || Core.FOUND_FROM_GENERAL;
    var foundBox = el('div', 'field');
    foundBox.dataset.field = 'foundFrom';
    foundBox.appendChild(el('label', '', 'พบจาก'));
    foundBox.appendChild(chipGroup(Core.FOUND_FROM_ORDER, Core.FOUND_FROM, found, function (code) { found = code; }));
    foundBox.appendChild(el('span', 'hint', 'ถ้าไม่ใช่งานทั่วไป ชื่องานใน SAP จะใช้กลุ่ม SE และเปิดเป็น AY'));
    foundBox.appendChild(el('small', 'field-error'));
    form.appendChild(foundBox);

    var note = impact.note || '';
    textArea(form, 'note', 'หมายเหตุ (ไม่บังคับ)', 'เช่น กั้นพื้นที่ก่อนเข้าซ่อม', note, function (t) { note = t; });
    if ((data.impact.assessments || []).length > 1) form.appendChild(el('p', 'notice', 'ระบบใช้ระดับที่ด่วนกว่า ระหว่างระดับอันตรายกับความเร่งด่วนของหัวหน้าแผนก'));
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'primary', 'บันทึกการประเมิน');
    submit.type = 'submit';
    form.appendChild(submit);
    var fail = function (message) {
      error.textContent = message;
      error.classList.remove('hidden');
      submit.disabled = false;
      submit.textContent = 'บันทึกการประเมิน';
    };
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      showFieldErrors(form, hazard ? {} : { hazard: 'กรุณาเลือกระดับอันตราย' });
      if (!hazard) return;
      var picked = hazard;
      var none = picked === Core.HAZARD_NONE;
      if (none && !window.confirm('ไม่อันตราย: ระบบจะเอา "ความปลอดภัย" ออกจากงานนี้ และจดว่าคุณเป็นคนเอาออก ยืนยันไหม?')) return;
      submit.disabled = true;
      submit.textContent = 'กำลังบันทึก…';
      api('assessImpact', { jobId: data.job.jobId, assessor: 'SAFETY', hazard: picked, foundFrom: found, note: note.trim() })
        .then(function (res) {
          if (res.ok) return nav.go(none ? 'บันทึกแล้ว: ไม่อันตราย เอาความปลอดภัยออกจากงานแล้ว' : 'บันทึกการประเมินแล้ว: ' + Core.HAZARD[picked]);
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          fail(res.error.message);
        })
        .catch(function () { fail('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง'); });
    });
    main.appendChild(form);
  }

  // app-simplify 01: บอกว่ากำลังประเมินแทนใคร (หัวหน้าแผนกแทน จป · หัวหน้ากะแทนเมื่องานรอเกินกำหนด) · rows = แถวผลประเมินที่จะบันทึก
  function proxyNotice(form, rows) {
    var names = rows.filter(function (a) { return a.assessAs === 'DEPT_HEAD' || a.assessAs === 'LEAD'; })
      .map(function (a) { return a.label; });
    if (!names.length) return;
    var lead = rows.some(function (a) { return a.assessAs === 'LEAD'; });
    form.appendChild(el('p', 'notice', 'คุณประเมินแทน ' + names.join(' และ ') + (lead ? ' เพราะงานรอประเมินเกินกำหนด' : '') +
      ' · ระบบจดว่าประเมินแทน และผู้ประเมินตัวจริงเปลี่ยนผลทีหลังได้'));
  }

  // app-simplify 01: หน้าเดียวสองช่อง (ระดับอันตราย + ความเร่งด่วน) สำหรับคนที่ประเมินได้ทั้งสอง (หัวหน้าแผนก หัวหน้ากะเมื่อเกินกำหนด แอดมิน)
  // กดบันทึกครั้งเดียว ส่ง assessors ทั้งสอง · ระบบใช้ระดับที่ด่วนกว่า · ปุ่มแถวเดียวทั้งหน้า ให้อยู่ในจอเดียว (mistakes ข้อ 28)
  function showBothAssess(me, data, nav) {
    var rows = data.impact.assessments || [];
    var dept = rows.filter(function (a) { return a.code === 'DEPT'; })[0] || {};
    var safety = rows.filter(function (a) { return a.code === 'SAFETY'; })[0] || {};
    var main = screen('ประเมินงาน');
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'ประเมินงาน'));
    proxyNotice(form, rows);
    var levels = data.impact.hazardLevels;
    var hazard = safety.hazard || '';
    var level = dept.level || '';
    var hazardHint = function () {
      if (!hazard) return 'เลือก 1 ระดับ';
      return hazard === Core.HAZARD_NONE ? 'ไม่อันตราย: เอาผลกระทบความปลอดภัยออกจากงาน' : 'นับเป็น ' + Core.LEVEL[levels[hazard]];
    };
    var hint = el('span', 'hint', hazardHint());
    var box = el('div', 'field');
    box.dataset.field = 'hazard';
    box.appendChild(el('label', '', 'ระดับอันตราย (ความปลอดภัย) *'));
    box.appendChild(chipGroup(Core.HAZARD_ORDER, Core.HAZARD, hazard, function (code) { hazard = code; hint.textContent = hazardHint(); }));
    box.appendChild(hint);
    box.appendChild(el('small', 'field-error'));
    form.appendChild(box);

    var found = safety.foundFrom || Core.FOUND_FROM_GENERAL;
    var foundBox = el('div', 'field');
    foundBox.dataset.field = 'foundFrom';
    foundBox.appendChild(el('label', '', 'พบจาก'));
    foundBox.appendChild(chipGroup(Core.FOUND_FROM_ORDER, Core.FOUND_FROM, found, function (code) { found = code; }));
    foundBox.appendChild(el('small', 'field-error'));
    form.appendChild(foundBox);

    var levelBox = el('div', 'field');
    levelBox.dataset.field = 'level';
    levelBox.appendChild(el('label', '', 'ความเร่งด่วน (การผลิต / NCP) *'));
    levelBox.appendChild(chipGroup(Core.LEVEL_ORDER, Core.LEVEL, level, function (code) { level = code; }));
    levelBox.appendChild(el('small', 'field-error'));
    form.appendChild(levelBox);

    var note = safety.note || dept.note || '';
    textArea(form, 'note', 'หมายเหตุ (ไม่บังคับ)', 'เช่น กั้นพื้นที่ก่อนเข้าซ่อม', note, function (t) { note = t; });
    form.appendChild(el('p', 'notice', 'ระบบใช้ระดับที่ด่วนกว่า ระหว่างระดับอันตรายกับความเร่งด่วน'));
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'primary', 'บันทึกการประเมิน');
    submit.type = 'submit';
    form.appendChild(submit);
    var fail = function (message) {
      error.textContent = message;
      error.classList.remove('hidden');
      submit.disabled = false;
      submit.textContent = 'บันทึกการประเมิน';
    };
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var fields = {};
      if (!hazard) fields.hazard = 'กรุณาเลือกระดับอันตราย';
      if (!level) fields.level = 'กรุณาเลือกระดับความเร่งด่วน';
      showFieldErrors(form, fields);
      if (Object.keys(fields).length) return;
      var none = hazard === Core.HAZARD_NONE;
      if (none && !window.confirm('ไม่อันตราย: ระบบจะเอา "ความปลอดภัย" ออกจากงานนี้ และจดว่าคุณเป็นคนเอาออก ยืนยันไหม?')) return;
      submit.disabled = true;
      submit.textContent = 'กำลังบันทึก…';
      api('assessImpact', { jobId: data.job.jobId, assessors: ['DEPT', 'SAFETY'], level: level, hazard: hazard, foundFrom: found, note: note.trim() })
        .then(function (res) {
          if (res.ok) return nav.go('บันทึกการประเมินแล้ว: ' + Core.HAZARD[hazard] + ' · ' + Core.LEVEL[level]);
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          fail(res.error.message);
        })
        .catch(function () { fail('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง'); });
    });
    main.appendChild(form);
  }

  // ปุ่มเลือก 1 ค่าเรียงเป็นแถว (ขึ้นบรรทัดใหม่เองเมื่อจอแคบ) · codes ตามลำดับ · labels = { code: ชื่อ } · onPick(code)
  function chipGroup(codes, labels, selected, onPick) {
    var chips = el('div', 'chips');
    codes.forEach(function (code) {
      var chip = el('button', 'chip', labels[code]);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(code === selected));
      chip.addEventListener('click', function () {
        Array.prototype.forEach.call(chips.children, function (c, i) { c.setAttribute('aria-pressed', String(codes[i] === code)); });
        onPick(code);
      });
      chips.appendChild(chip);
    });
    return chips;
  }

  // ---------- ผู้แจ้งยืนยัน (ใบงาน 29) และผู้แจ้งแก้เอง (ใบงาน 25) ----------

  // กล่องในหน้ารายละเอียด: ผู้แจ้งเห็นปุ่มหายแล้ว/ยังไม่หาย · หัวหน้ากะเห็นว่าผู้แจ้งยืนยันแล้วหรือยัง
  function reporterConfirmCard(me, data, self) {
    var info = data.reporterConfirm || {};
    var a = data.actions || {};
    if (!a.confirm && !info.state) return null;
    var card = el('section', 'card');
    var head = el('div', 'job-head');
    head.appendChild(el('h2', 'card-title', 'ผู้แจ้งยืนยัน'));
    // ป้ายสถานะการยืนยันมีไว้ให้หัวหน้ากะดู ผู้แจ้งที่ยังต้องกดเห็นแค่ปุ่ม
    var b = !a.confirm && confirmBadge({ reporterConfirm: info.state });
    if (b) head.appendChild(b);
    card.appendChild(head);
    if (info.state === 'CONFIRMED') {
      card.appendChild(el('p', 'muted', 'ผู้แจ้งยืนยันว่าหายแล้ว · ' + shortTime(info.at)));
      return card;
    }
    if (!a.confirm) {
      card.appendChild(el('p', 'muted', 'ผู้แจ้งยังไม่ได้กดยืนยัน หัวหน้ากะปิดงานได้เลยถ้ายืนยันเองว่าซ่อมเสร็จจริง'));
      return card;
    }
    card.appendChild(el('p', '', 'ช่างซ่อมเสร็จแล้ว ไปดูที่หน้างานแล้วบอกเราว่าหายหรือยัง'));
    var error = el('p', 'error hidden');
    var ok = actionButton('primary', 'หายแล้ว', function () {
      ok.disabled = true;
      ok.textContent = 'กำลังส่ง…';
      api('confirmRepair', { jobId: data.job.jobId })
        .then(function (res) {
          if (res.ok) return self.go('ขอบคุณ ส่งให้หัวหน้ากะปิดงานแล้ว');
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          ok.disabled = false;
          ok.textContent = 'หายแล้ว';
        })
        .catch(function () {
          error.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          error.classList.remove('hidden');
          ok.disabled = false;
          ok.textContent = 'หายแล้ว';
        });
    });
    card.appendChild(ok);
    card.appendChild(actionButton('', 'ยังไม่หาย', function () { showNotFixed(me, data, self); }));
    card.appendChild(error);
    return card;
  }

  // ผู้แจ้งบอกว่ายังไม่หาย: เหตุผลบังคับ แล้วงานกลับไปให้ช่างทันที
  function showNotFixed(me, data, nav) {
    var job = data.job;
    var main = screen('ยังไม่หาย');
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'ยังไม่หาย'));
    var reason = '';
    textArea(form, 'reason', 'ยังไม่หายตรงไหน (บังคับ)', 'เช่น ยังซึมที่ข้อต่อด้านล่าง', '', function (t) { reason = t; });
    form.appendChild(el('p', 'notice', 'งานกลับไปให้ช่างซ่อมต่อ พร้อมข้อความนี้'));
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'primary', 'ส่งกลับให้ช่าง');
    submit.type = 'submit';
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var fields = reason.trim() ? {} : { reason: 'กรุณาบอกว่ายังไม่หายตรงไหน' };
      showFieldErrors(form, fields);
      if (fields.reason) return;
      submit.disabled = true;
      submit.textContent = 'กำลังส่ง…';
      error.classList.add('hidden');
      api('rejectRepair', { jobId: job.jobId, reason: reason.trim() })
        .then(function (res) {
          if (res.ok) return nav.go('ส่งกลับให้ช่างแล้ว');
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'ส่งกลับให้ช่าง';
        })
        .catch(function () {
          error.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'ส่งกลับให้ช่าง';
        });
    });
    main.appendChild(form);
  }

  // ผู้แจ้งแก้เองแล้ว (ใบงาน 25): รูปหลังแก้ + บันทึก แล้วรอหัวหน้ากะตรวจและปิด
  function showSelfFix(me, data, nav) {
    showRepairForm(me, data, nav, {
      title: 'แก้เองแล้ว',
      photoLabel: 'ถ่ายรูปหลังแก้ 1–3 รูป *',
      noteLabel: 'แก้อะไรไป (บังคับ)',
      notePlaceholder: 'เช่น ขันน็อตที่หลวม',
      noteMissing: 'กรุณาบอกว่าแก้อะไรไป',
      notice: 'งานไม่ต้องเปิด Noti · หัวหน้ากะจะตรวจแล้วปิดงาน',
      button: 'ส่ง แก้เสร็จแล้ว',
      action: 'selfFix',
      done: function () { nav.go('ส่งแล้ว รอหัวหน้ากะตรวจและปิดงาน'); },
    });
  }

  // แก้เสร็จหน้างาน: ปิดงานโดยไม่เปิด Noti (สวิตช์ ALLOW_CLOSE_WITHOUT_NOTI เปิด)
  function showFixOnSite(me, data, nav) {
    showRepairForm(me, data, nav, {
      title: 'แก้เสร็จหน้างาน',
      photoLabel: 'ถ่ายรูปหลังแก้ (บังคับ 1 รูป) *',
      noteLabel: 'แก้อะไรไป (บังคับ)',
      notePlaceholder: 'เช่น รีเซ็ตเบรกเกอร์',
      noteMissing: 'กรุณาบอกว่าแก้อะไรไป',
      notice: 'ปิดงานโดยไม่มีเลข Noti · ใช้ได้เมื่อแอดมินเปิดสวิตช์',
      button: 'ปิดงาน',
      action: 'closeWithoutNoti',
      done: function () { afterDone(me, nav, 'ปิดงาน ' + data.job.jobId + ' แล้ว (แก้เสร็จหน้างาน)'); },
    });
  }

  // แนบรูปหลังซ่อม: ช่างส่งแล้วได้การ์ดยืนยันในแชท (ส่ง "ซ่อมเสร็จ R-…" แล้ว webhook ตอบ)
  function showAfterRepair(me, data, nav) {
    showRepairForm(me, data, nav, {
      title: 'แนบรูปหลังซ่อม',
      photoLabel: 'รูปหลังซ่อม 1–3 รูป *',
      noteLabel: 'ซ่อมอะไรไป (บังคับ)',
      notePlaceholder: 'เช่น เปลี่ยนซีลปั๊ม',
      noteMissing: 'กรุณาบอกว่าซ่อมอะไรไป',
      button: 'ส่ง ซ่อมเสร็จ',
      action: 'markRepaired',
      done: function () {
        sendChatText('ซ่อมเสร็จ ' + data.job.jobId);
        showRepairDone(me, data.job);
      },
    });
  }

  function showRepairDone(me, job) {
    var main = screen('ซ่อมเสร็จ');
    var card = el('section', 'card done');
    card.appendChild(el('div', 'done-mark', '✓'));
    card.appendChild(el('p', 'muted', 'บันทึกซ่อมเสร็จแล้ว'));
    card.appendChild(el('p', 'job-id', job.jobId));
    card.appendChild(el('p', '', job.title));
    card.appendChild(el('p', 'notice', 'ผู้แจ้งจะกดยืนยันว่าหายแล้ว แล้วหัวหน้ากะแผนก' + job.department + ' ปิดงาน · บอกผู้แจ้งด้วยว่าซ่อมเสร็จแล้ว'));
    card.appendChild(actionButton('primary', 'กลับไปที่แชท', function () { liff.closeWindow(); }));
    if (todoReplaces(me, 'repair')) card.appendChild(actionButton('', 'ดูงานที่ต้องทำ', function () { showTodo(me); }));
    else card.appendChild(actionButton('', 'ดูงานรอซ่อม', function () { showQueue(me, 'repair'); }));
    main.appendChild(card);
  }

  // ---------- ส่งกลับให้ช่าง (ใบงาน 14) ----------

  function showSendBack(me, data, nav) {
    var job = data.job;
    var main = screen('ส่งกลับให้ช่าง');
    backButton(main, nav);
    main.appendChild(jobSummary(me, data, nav));
    var form = el('form', 'card');
    form.noValidate = true;
    form.appendChild(el('h1', '', 'ส่งกลับให้ช่าง'));
    var reason = '';
    textArea(form, 'reason', 'ยังไม่เรียบร้อยตรงไหน (บังคับ)', 'เช่น ยังมีน้ำซึมที่ข้อต่อด้านล่าง', '', function (text) { reason = text; });
    form.appendChild(el('p', 'warning', sendBackWarning(job.selfFix)));
    var error = el('p', 'error hidden');
    form.appendChild(error);
    var submit = el('button', 'primary', 'ส่งกลับ');
    submit.type = 'submit';
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var fields = reason.trim() ? {} : { reason: 'กรุณาบอกว่ายังไม่เรียบร้อยตรงไหน' };
      showFieldErrors(form, fields);
      if (fields.reason) return;
      submit.disabled = true;
      submit.textContent = 'กำลังส่ง…';
      error.classList.add('hidden');
      api('sendBack', { jobId: job.jobId, reason: reason.trim() })
        .then(function (res) {
          if (res.ok) return backToList(me, 'close', 'ส่ง ' + job.jobId + ' กลับให้ช่างแล้ว');
          if (res.error.details && res.error.details.fields) showFieldErrors(form, res.error.details.fields);
          error.textContent = res.error.message;
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'ส่งกลับ';
        })
        .catch(function () {
          error.textContent = 'ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง';
          error.classList.remove('hidden');
          submit.disabled = false;
          submit.textContent = 'ส่งกลับ';
        });
    });
    main.appendChild(form);
  }

  // ---------- งานที่ต้องทำ (app-simplify 02 · mockup ฉบับ 3) ----------
  // กลุ่มลงมือได้อยู่บน (การ์ดพร้อมปุ่ม) · กลุ่มบอกให้รู้พับไว้ล่าง (รายการสั้น) · ทำจากรายการแล้วโหลดหน้าใหม่พร้อมข้อความสั้น

  // โรลที่มีหน้างานที่ต้องทำ · พนักงานใช้กลุ่ม "รอคุณยืนยัน" บนหน้างานของฉัน (ใบ 04) · Planner ผอ. ใช้หน้าภาพรวม (ใบ 05)
  var TODO_ROLES = ['LEAD', 'SAFETY', 'DEPT_HEAD', 'TECH', 'ADMIN'];

  function hasTodo(me) {
    return TODO_ROLES.indexOf(me.role) >= 0;
  }

  // คิวเดิมที่หน้างานที่ต้องทำของโรลนี้ใช้แทน (ลิงก์คิวเก่าพามาหน้านี้ · ทำเสร็จกลับหน้านี้)
  // แอดมินยังใช้คิวงานเดิม เพราะงานที่ต้องทำของแอดมินคืองานดูแลระบบ
  var TODO_REPLACES = { LEAD: ['noti', 'close', 'assess'], SAFETY: ['noti', 'close', 'assess'], DEPT_HEAD: ['noti', 'close', 'assess'], TECH: ['repair'] };

  function todoReplaces(me, view) {
    return (TODO_REPLACES[me.role] || []).indexOf(view) >= 0;
  }

  // ทำเสร็จแล้วกลับไปไหน: คิวที่หน้างานที่ต้องทำใช้แทนกลับหน้านั้น ที่เหลือกลับคิวเดิม
  function backToList(me, view, notice) {
    if (todoReplaces(me, view)) return showTodo(me, notice);
    showQueue(me, view, notice);
  }

  // warning: คำเตือนหลังทำสำเร็จ (เช่น อนุมัติหัวหน้ากะที่ไม่มีอีเมล) แสดงแยกจากข้อความสำเร็จ
  function showTodo(me, notice, warning) {
    loading('งานที่ต้องทำ');
    api('todo')
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        renderTodo(me, res.data, notice, warning);
      })
      .catch(function () { showError('โหลดงานที่ต้องทำไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  var TODO_EMPTY = { close: 'ไม่มีงานรอปิด ✓', noti: 'ไม่มีงานรอเปิด Noti ✓', assess: 'ไม่มีงานรอคุณประเมิน ✓', follow: 'ไม่มีงานรอคำตอบ ✓', users: 'ไม่มีคำขอใหม่ ✓' };

  // กลุ่มลงมือได้ที่ว่างแล้วไม่ต้องแสดง: ประเมินแทน (ทางสำรอง) · งานหัวหน้ากะของ จป (กลุ่มหลักของ จป คือประเมิน)
  // · คอมรุ่นเก่าและสถานะไม่ตรงกับ SAP ของแอดมิน (ว่างเป็นปกติ)
  function hideEmpty(me, group) {
    return !group.count && (group.code === 'assess-proxy' || group.code === 'pcs' || group.code === 'mismatch' ||
      (me.role === 'SAFETY' && group.code !== 'assess'));
  }

  function renderTodo(me, data, notice, warning) {
    // ช่าง: คิวงานรอซ่อมเดิมทุกอย่าง (ตัวกรองพื้นที่ ป้ายด่วน ส่งกลับ ค้าง) เปลี่ยนแค่ชื่อ (สเปกข้อ 12)
    var repair = me.role === 'TECH' && data.groups.filter(function (g) { return g.code === 'repair'; })[0];
    if (repair) return renderQueue(me, 'repair', { jobs: repair.jobs, now: data.now }, notice, '', true);
    var main = screen('งานที่ต้องทำ');
    var nav = { label: '‹ งานที่ต้องทำ', go: function (n) { showTodo(me, n); } };
    var head = el('section', 'card');
    var top = el('div', 'card-head');
    // แผนกในหัวเฉพาะโรลที่ดูงานแผนกตัวเอง · แอดมินดูทุกแผนก
    var scope = me.role !== 'ADMIN' && data.department ? ' · ' + data.department : '';
    top.appendChild(el('h1', '', 'งานที่ต้องทำ' + scope));
    top.appendChild(actionButton('small', 'โหลดใหม่', function () { showTodo(me); }));
    head.appendChild(top);
    quotaLines(data.quota, head);
    main.appendChild(head);
    if (notice) main.appendChild(el('p', 'success', notice));
    if (warning) main.appendChild(el('p', 'warning', '⚠️ ' + warning));
    var total = data.groups.reduce(function (sum, g) { return sum + g.count; }, 0);
    if (!total) {
      var done = el('section', 'card');
      done.appendChild(el('p', 'todo-done', 'วันนี้ไม่มีงานรอคุณ ✓'));
      main.appendChild(done);
      adminQueues(me, main);
      return;
    }
    data.groups.filter(function (g) { return g.action && !hideEmpty(me, g); }).forEach(function (g) {
      var card = el('section', 'card');
      card.appendChild(groupHead('h2', g.title, g.count, false));
      if (!g.count) card.appendChild(el('p', 'muted', TODO_EMPTY[g.code] || 'ไม่มีงาน ✓'));
      if (g.code === 'users') pendingUserRows(me, g, card);
      else if (g.code === 'pcs') oldPcRows(me, data, g, card);
      else if (g.code === 'mismatch') {
        // sap-helper 19: ชื่องาน + สถานะใน SAP · แตะงานเข้าหน้ารายละเอียด (ป้ายและคำแนะนำอยู่ที่นั่น)
        g.jobs.forEach(function (job) {
          var line = el('button', 'mini');
          line.type = 'button';
          var left = el('span', 'mini-two');
          left.appendChild(el('span', '', job.title + (me.role === 'ADMIN' && job.department ? ' · ' + job.department : '')));
          if (job.sapMismatch) left.appendChild(el('small', 'muted', 'Noti ' + Core.formatNoti(job.notiNo) + ' · ' + job.sapMismatch.label));
          line.appendChild(left);
          line.addEventListener('click', function () { showJob(me, job.jobId, nav); });
          card.appendChild(line);
        });
      } else g.jobs.forEach(function (job) { card.appendChild(todoCard(me, data, g.code, job, nav)); });
      main.appendChild(card);
    });
    data.groups.filter(function (g) { return !g.action && g.count; }).forEach(function (g) {
      var box = el('details', 'card info-group');
      box.appendChild(groupHead('summary', g.title, g.count, true));
      g.jobs.forEach(function (job) {
        var line = el('button', 'mini');
        line.type = 'button';
        if (g.code === 'proxied') {
          // app-simplify 03: "หัวหน้าแผนก (แทน จป): Low" ใต้ชื่องาน · ขวา = ประเมินเมื่อไร
          var left = el('span', 'mini-two');
          left.appendChild(el('span', '', job.title));
          left.appendChild(el('small', 'muted', job.proxied.map(proxiedText).join(' · ')));
          line.appendChild(left);
          line.appendChild(el('span', '', Core.ageText(job.proxied[0].at, data.now) + 'ก่อน'));
        } else {
          line.appendChild(el('span', '', job.title));
          line.appendChild(el('span', '', g.code === 'assess-first' ? job.waiting : g.code === 'sap' ? job.sapTodo : todoAge(job, data.now)));
        }
        line.addEventListener('click', function () { showJob(me, job.jobId, nav); });
        box.appendChild(line);
      });
      if (g.code === 'pc') box.appendChild(el('p', 'notice', 'เปิดด้วยโปรแกรม "เปิด Noti" บนคอมกลาง · ถ้าโปรแกรมใช้ไม่ได้ ใส่เลข Noti เองได้ในหน้ารายละเอียดงาน'));
      if (g.code === 'sap') box.appendChild(el('p', 'notice', 'ปิด · reject · ยกเลิก Noti ใน SAP ที่คอมกลาง ดูได้ในแท็บ "รอทำใน SAP" ของโปรแกรม "เปิด Noti"'));
      if (g.code === 'proxied') box.appendChild(el('p', 'notice', 'แตะงานเพื่อดูหรือเปลี่ยนระดับ · ผลของคุณใช้แทนผลที่ประเมินแทนได้เสมอ'));
      main.appendChild(box);
    });
    adminQueues(me, main);
  }

  // แอปใช้ง่าย 11 (จากรีวิวใบ 04): เมนูแอดมินไม่มีปุ่มคิวแล้ว งานที่ต้องทำของแอดมินเป็นงานดูแลระบบ
  // จึงมีทางเข้าคิวงานซ่อมเดิมและภาพรวมไว้ท้ายหน้านี้ (ตัดสินเองยังไม่ได้ถามเจ้าของ · ใบ 11)
  var ADMIN_QUEUES = [['noti', 'รอเปิด Noti'], ['close', 'รอปิดงาน'], ['repair', 'รอซ่อม'], ['assess', 'รอประเมิน']];

  function adminQueues(me, main) {
    if (me.role !== 'ADMIN') return;
    var card = el('section', 'card');
    card.appendChild(el('h2', '', 'คิวงานซ่อม · ทุกแผนก'));
    var bar = el('div', 'chips');
    ADMIN_QUEUES.forEach(function (q) {
      bar.appendChild(actionButton('chip', q[1], function () { showQueue(me, q[0]); }));
    });
    bar.appendChild(actionButton('chip', 'ภาพรวม', function () { showOverview(me); }));
    card.appendChild(bar);
    main.appendChild(card);
  }

  // ---------- งานที่ต้องทำของแอดมิน (app-simplify 04 · สเปกข้อ 13) ----------

  // app-simplify 10 (สเปกข้อ 49): ยอดข้อความฟรีหลังรอบเช้าล่าสุด และเช้าที่มีการ์ดไม่ได้ส่ง · โรลอื่นไม่มี quota
  function quotaLines(quota, box) {
    if (!quota) return;
    if (quota.at) {
      box.appendChild(el('p', 'muted', quota.limit
        ? 'ข้อความฟรีเดือนนี้ใช้ไป ' + quota.used + ' จาก ' + quota.limit
        : 'บัญชี LINE ไม่ใช่แผนฟรี ระบบหยุดส่งการ์ดตอนเช้า'));
    }
    if (quota.missed) box.appendChild(el('p', 'warning', '⚠️ เช้า ' + quota.missed.at.slice(0, 10) + ' มีการ์ดไม่ได้ส่ง ' + quota.missed.count + ' ใบ'));
  }

  // คนรออนุมัติ: อนุมัติด้วยโรลที่ขอ (approveUsers เดิม) · ปฏิเสธหรือแก้แผนกไปหน้าจัดการผู้ใช้
  function pendingUserRows(me, group, card) {
    group.users.forEach(function (u) {
      var item = el('div', 'person');
      var info = el('div', 'person-info');
      var name = u.realName || u.lineName;
      info.appendChild(el('strong', '', name));
      info.appendChild(el('small', 'muted', 'ขอเป็น ' + (ROLE_LABEL[u.requestedRole] || u.requestedRole) + ' · ' + u.department));
      if (u.canNoti) info.appendChild(badge('เปิด Noti ใน SAP ได้', 'info'));
      if (Core.emailRequired(u.requestedRole) && !u.hasEmail) info.appendChild(badge('ไม่มีอีเมล', 'warn'));
      item.appendChild(info);
      var actions = el('div', 'person-actions');
      var error = el('p', 'error hidden');
      var approve = actionButton('primary small', 'อนุมัติ', function () {
        sheetSubmit(approve, 'กำลังอนุมัติ…', error, function () { return api('approveUsers', { approvals: [{ userId: u.userId }] }); },
          // อนุมัติหัวหน้ากะ/จป ที่ไม่มีอีเมลได้ แต่มีคำเตือน (sap-helper 04)
          function (res) { showTodo(me, 'อนุมัติ ' + name + ' แล้ว', res.data.warning); });
      });
      actions.appendChild(approve);
      item.appendChild(actions);
      card.appendChild(item);
      card.appendChild(error);
    });
    if (group.count) {
      var more = el('button', 'link', 'ปฏิเสธ หรือแก้แผนก/โรลก่อนอนุมัติ → จัดการผู้ใช้');
      more.type = 'button';
      more.addEventListener('click', function () { showUsers(me); });
      card.appendChild(more);
    }
  }

  // คอมที่ยังใช้อยู่แต่รุ่นเก่ากว่ารุ่นต่ำสุด (Config SAP_HELPER_MIN_VERSION) · แตะแล้วไปหน้าคอมที่ผูก
  function oldPcRows(me, data, group, card) {
    group.devices.forEach(function (d) {
      var line = el('button', 'mini');
      line.type = 'button';
      line.appendChild(el('span', '', (d.label || d.pcName) + ' · บัญชี ' + d.winUser));
      line.appendChild(el('span', '', 'รุ่น ' + (d.lastVersion || '?') + ' (ต้อง ' + data.helperMinVersion + ')'));
      line.addEventListener('click', function () { showDevices(me); });
      card.appendChild(line);
    });
    if (group.count) card.appendChild(el('p', 'notice', 'อัปเดตโปรแกรม "เปิด Noti" บนคอมเครื่องนั้นเป็นรุ่นใหม่ · ระหว่างนี้เครื่องนั้นดูคิวได้ แต่เปิด Noti ไม่ได้'));
  }

  function groupHead(tag, title, count, quiet) {
    var head = el(tag, 'tgroup-head');
    head.appendChild(el(tag === 'summary' ? 'span' : 'h2', '', title));
    head.appendChild(el('span', 'count' + (quiet || !count ? ' quiet' : ''), String(count)));
    return head;
  }

  // "ด่วน · 2 ชม." ในรายการสั้น
  function todoAge(job, now) {
    var level = job.impact && Core.LEVEL[job.impact.level];
    return [level, Core.ageText(job.createdAt, now)].filter(Boolean).join(' · ');
  }

  // "หัวหน้ากะ (แทนหัวหน้าแผนก): ปกติ" · "หัวหน้าแผนก (แทน จป): Low"
  function proxiedText(p) {
    return Core.assessorLabel(p.code, p.proxy) + ': ' + (p.hazard ? Core.HAZARD[p.hazard] : Core.LEVEL[p.level]);
  }

  // การ์ดงาน 1 งานในกลุ่มลงมือได้ · แตะชื่องานเข้าหน้ารายละเอียด
  function todoCard(me, data, code, job, nav) {
    if (code === 'assess' || code === 'assess-proxy') return assessCard(me, data, job, nav);
    if (code === 'follow') return followCard(me, data, job, nav);
    var card = el('div', 'tcard');
    var info = el('button', 'tcard-info');
    info.type = 'button';
    var top = el('div', 'job-head');
    top.appendChild(el('strong', '', job.title));
    top.appendChild(listBadge(job));
    info.appendChild(top);
    var place = [job.areaName, job.locationDetail].filter(Boolean).join(' · ');
    var meta = code === 'close'
      ? [place, repairerText(job), (job.selfFix ? 'แก้เสร็จ ' : 'ซ่อมเสร็จ ') + Core.ageText(job.repairedAt || job.since, data.now) + 'ก่อน']
      : [place, 'แจ้งมา ' + Core.ageText(job.createdAt, data.now)];
    info.appendChild(el('small', 'muted', meta.filter(Boolean).join(' · ')));
    info.addEventListener('click', function () { showJob(me, job.jobId, nav); });
    if (code === 'close') {
      card.appendChild(info);
      var pair = el('div', 'pair');
      pair.appendChild(pairPhoto(job.jobId, job.photoBefore, 'ก่อนซ่อม'));
      pair.appendChild(pairPhoto(job.jobId, job.photoAfter, (job.selfFix ? 'หลังแก้' : 'หลังซ่อม') + (job.repairNote ? ' · "' + job.repairNote + '"' : '')));
      card.appendChild(pair);
    } else {
      var row = el('div', 'tcard-top');
      row.appendChild(job.thumb ? thumbImage(job.jobId, job.thumb, true) : el('div', 'thumb'));
      row.appendChild(info);
      card.appendChild(row);
    }
    var badges = impactBadges(job.impact);
    var confirm = code === 'close' && confirmBadge(job);
    if (confirm) badges.appendChild(confirm);
    if (badges.childNodes.length) card.appendChild(badges);
    if (code === 'close') {
      var buttons = el('div', 'btn-row');
      buttons.appendChild(actionButton('primary small', 'ปิดงาน', function () { closeSheet(me, job); }));
      buttons.appendChild(actionButton('small', 'ส่งกลับ', function () { sendBackSheet(me, data, job); }));
      card.appendChild(buttons);
    } else if (job.notiReady) {
      card.appendChild(actionButton('primary small', 'ใส่เลข Noti', function () { openNotiForm(me, job.jobId, nav); }));
    } else {
      card.appendChild(el('p', 'warning', job.waiting + ' ประเมินก่อน จึงจะใส่เลข Noti ได้'));
    }
    return card;
  }

  // ---------- ประเมินจากรายการ (app-simplify 03 · สเปกข้อ 8, 10, 53–54) ----------
  // กดระดับ → ปุ่มยืนยันขึ้น (กันกดพลาด) → บันทึกด้วย assessImpact เดิม · สองช่อง = เลือกครบทั้งสองแล้วยืนยันครั้งเดียว
  // หมายเหตุและการเปลี่ยนใจทีหลังใช้หน้าประเมินแบบละเอียดในหน้ารายละเอียดงาน

  // จุดสีของปุ่มระดับ (mockup ฉบับ 3) · ความเร่งด่วน 4 ระดับ · ระดับอันตราย 5 ระดับ (ไม่อันตราย = จุดขาว)
  var LEVEL_DOT = { URGENT: 'l1', HIGH: 'l2', NORMAL: 'l3', LOW: 'l4' };
  var HAZARD_DOT = { CRITICAL: 'l1', SERIOUS: 'l2', MODERATE: 'l3', MINOR: 'l4', NONE: 'l0' };

  function assessCard(me, data, job, nav) {
    var card = el('div', 'tcard');
    var info = el('button', 'tcard-info');
    info.type = 'button';
    info.appendChild(el('strong', '', job.title));
    // จป เห็นงานทุกแผนก จึงบอกแผนกด้วย
    var place = [me.role === 'SAFETY' ? job.department : '', job.areaName, job.locationDetail].filter(Boolean).join(' · ');
    info.appendChild(el('small', 'muted', [place, 'แจ้งมา ' + Core.ageText(job.createdAt, data.now)].filter(Boolean).join(' · ')));
    info.addEventListener('click', function () { showJob(me, job.jobId, nav); });
    var top = el('div', 'tcard-top');
    top.appendChild(job.thumb ? thumbImage(job.jobId, job.thumb, true) : el('div', 'thumb'));
    top.appendChild(info);
    card.appendChild(top);
    var a = job.assess;
    var badges = el('span', 'badges');
    a.impacts.forEach(function (c) { badges.appendChild(badge(Core.IMPACT[c], 'warn')); });
    // ผลที่มีแล้ว เช่น "จป: High" ให้หัวหน้าแผนกเห็นก่อนกดความเร่งด่วน
    a.results.forEach(function (r) {
      badges.appendChild(badge(Core.assessorLabel(r.code, r.proxy) + ': ' + (r.hazard ? Core.HAZARD[r.hazard] : Core.LEVEL[r.level]), 'ok'));
    });
    card.appendChild(badges);

    var form = data.assessForm || { hazardLevels: {}, levelDays: {} };
    var picks = {};
    var found = Core.FOUND_FROM_GENERAL;
    var proxy = a.slots.some(function (s) { return s.as !== 'SELF'; });
    var labelled = a.slots.length > 1 || proxy;
    var confirm = actionButton('primary hidden', 'ยืนยัน', function () { save(); });
    var error = el('p', 'error hidden');
    var summary = function () {
      return a.slots.map(function (s) {
        if (s.code === 'DEPT') return Core.LEVEL[picks.DEPT];
        if (picks.SAFETY === Core.HAZARD_NONE) return 'ไม่อันตราย (เอาความปลอดภัยออก)';
        var counts = form.hazardLevels[picks.SAFETY];
        return Core.HAZARD[picks.SAFETY] + (counts ? ' (นับเป็น ' + Core.LEVEL[counts] + ')' : '');
      }).join(' · ');
    };
    var update = function () {
      var ready = a.slots.every(function (s) { return picks[s.code]; });
      confirm.classList.toggle('hidden', !ready);
      if (ready) confirm.textContent = 'ยืนยัน: ' + summary();
    };
    a.slots.forEach(function (s) {
      var safety = s.code === 'SAFETY';
      if (labelled) {
        var title = safety ? 'ระดับอันตราย' : 'ระดับความเร่งด่วน';
        card.appendChild(el('small', 'slot-label', title + (s.as !== 'SELF' ? ' (แทน' + (safety ? ' ' : '') + Core.ASSESSOR[s.code] + ')' : '')));
      }
      var codes = safety ? Core.HAZARD_ORDER : Core.LEVEL_ORDER;
      var quick = el('div', 'quick');
      codes.forEach(function (c) {
        var none = safety && c === Core.HAZARD_NONE;
        var button = el('button', none ? 'wide' : '');
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.appendChild(el('span', 'dot ' + (safety ? HAZARD_DOT[c] : LEVEL_DOT[c])));
        button.appendChild(document.createTextNode(none ? 'ไม่อันตราย (เอาความปลอดภัยออก)' : safety ? Core.HAZARD[c] : Core.LEVEL[c]));
        button.addEventListener('click', function () {
          picks[s.code] = c;
          Array.prototype.forEach.call(quick.children, function (b, i) { b.setAttribute('aria-pressed', String(codes[i] === c)); });
          update();
        });
        quick.appendChild(button);
      });
      card.appendChild(quick);
      if (safety) {
        var select = document.createElement('select');
        select.className = 'found-from';
        select.setAttribute('aria-label', 'พบจาก');
        Core.FOUND_FROM_ORDER.forEach(function (c) {
          var option = el('option', '', (c === Core.FOUND_FROM_GENERAL ? 'พบจาก: ' : '') + Core.FOUND_FROM[c]);
          option.value = c;
          select.appendChild(option);
        });
        select.addEventListener('change', function () { found = select.value; });
        card.appendChild(select);
      } else {
        var days = form.levelDays;
        card.appendChild(el('small', 'muted', 'กำหนดแก้: ' + ['URGENT', 'HIGH', 'NORMAL'].filter(function (l) { return days[l]; })
          .map(function (l) { return Core.LEVEL[l] + ' ' + days[l] + ' วัน'; }).join(' · ')));
      }
    });
    if (proxy) {
      card.appendChild(el('small', 'muted', 'ระบบจดว่าคุณประเมินแทน' + (a.slots.some(function (s) { return s.as === 'LEAD'; }) ? ' เพราะงานรอประเมินเกินกำหนด' : '') +
        ' · ผู้ประเมินตัวจริงเปลี่ยนผลทีหลังได้'));
    }
    card.appendChild(error);
    card.appendChild(confirm);
    var more = el('button', 'link', 'ประเมินแบบละเอียด / ใส่หมายเหตุ');
    more.type = 'button';
    more.addEventListener('click', function () { showJob(me, job.jobId, nav); });
    card.appendChild(more);

    function save() {
      var payload = { jobId: job.jobId, foundFrom: found };
      if (a.slots.length > 1) payload.assessors = a.slots.map(function (s) { return s.code; });
      else payload.assessor = a.slots[0].code;
      if (picks.DEPT) payload.level = picks.DEPT;
      if (picks.SAFETY) payload.hazard = picks.SAFETY;
      var text = summary();
      sheetSubmit(confirm, 'กำลังบันทึก…', error, function () { return api('assessImpact', payload); },
        function () { showTodo(me, 'บันทึกการประเมิน ' + job.jobId + ' แล้ว: ' + text); });
    }
    return card;
  }

  // ---------- รอคำตอบ · ต้องตาม (หัวหน้าแผนก · สเปกข้อ 11) ----------
  // ปุ่มบันทึกการตามเปิดฟอร์มเดิมของหน้ารายละเอียดงาน (addFollowUp) บันทึกแล้วกลับหน้านี้
  function followCard(me, data, job, nav) {
    var card = el('div', 'tcard');
    var info = el('button', 'tcard-info');
    info.type = 'button';
    var head = el('div', 'job-head');
    head.appendChild(el('strong', '', job.title));
    head.appendChild(listBadge(job, true));
    info.appendChild(head);
    var f = job.followUp || {};
    var said = f.reason ? 'นัดตาม ' + dayMonth(f.nextDate) + ' ถึงแล้ว · ช่างบอก "' + f.reason + '"' : 'ยังไม่มีใครบอกว่าช้าเพราะอะไร';
    info.appendChild(el('small', 'muted', [job.notiNo ? 'Noti ' + Core.formatNoti(job.notiNo) : '', said].filter(Boolean).join(' · ')));
    info.addEventListener('click', function () { showJob(me, job.jobId, nav); });
    var top = el('div', 'tcard-top');
    top.appendChild(job.thumb ? thumbImage(job.jobId, job.thumb, true) : el('div', 'thumb'));
    top.appendChild(info);
    card.appendChild(top);
    card.appendChild(actionButton('primary small', 'บันทึกการตาม', function () {
      loading('บันทึกการตาม');
      api('jobDetail', { jobId: job.jobId })
        .then(function (res) {
          if (!res.ok) return showError(res.error.message);
          if (!res.data.followUpForm) return showTodo(me, 'งาน ' + job.jobId + ' ไม่ได้กำลังซ่อมแล้ว');
          showFollowUp(me, res.data, nav);
        })
        .catch(function () { showError('โหลดงานไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
    }));
    return card;
  }

  // "ช่าง สมชาย" · งานผู้แจ้งแก้เอง "แก้เองโดย สมชาย"
  function repairerText(job) {
    return job.repairedBy ? (job.selfFix ? 'แก้เองโดย ' : 'ช่าง ') + job.repairedBy : '';
  }

  function pairPhoto(jobId, fileId, caption) {
    var figure = el('figure');
    figure.appendChild(fileId ? thumbImage(jobId, fileId, true) : el('div', 'thumb'));
    figure.appendChild(el('figcaption', '', caption));
    return figure;
  }

  // แผ่นจากด้านล่าง: กดพื้นหลังหรือปุ่มยกเลิกเพื่อปิด
  function openSheet(build) {
    var bg = el('div', 'sheet-bg');
    var sheet = el('div', 'sheet');
    sheet.appendChild(el('div', 'grabber'));
    bg.appendChild(sheet);
    var close = function () { if (bg.parentNode) bg.parentNode.removeChild(bg); };
    bg.addEventListener('click', function (event) { if (event.target === bg) close(); });
    build(sheet, close);
    document.body.appendChild(bg);
    return close;
  }

  // ส่งคำสั่งจากปุ่มในแผ่น: ระหว่างส่งปุ่มกดไม่ได้ · ไม่สำเร็จบอกข้อความในแผ่น
  function sheetSubmit(button, busyText, error, request, onDone) {
    var label = button.textContent;
    var fail = function (message) {
      error.textContent = message;
      error.classList.remove('hidden');
      button.disabled = false;
      button.textContent = label;
    };
    button.disabled = true;
    button.textContent = busyText;
    error.classList.add('hidden');
    request()
      .then(function (res) {
        if (res.ok) return onDone(res);
        // ข้อผิดพลาดรายช่อง (เช่น เหตุผลยาวเกิน) บอกข้อความของช่องนั้นแทนข้อความรวม
        var fields = res.error.details && res.error.details.fields;
        var first = fields && Object.keys(fields)[0];
        fail(first ? fields[first] : res.error.message);
      })
      .catch(function () { fail('ส่งไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วกดอีกครั้ง'); });
  }

  // ปิดงานจากรายการ: ยังต้องติ๊กยืนยันตามกติกาเดิม (closeJob ตรวจซ้ำ)
  function closeSheet(me, job) {
    openSheet(function (sheet, close) {
      sheet.appendChild(el('h2', '', 'ปิดงาน ' + job.title));
      sheet.appendChild(el('p', 'muted', [job.jobId, job.notiNo ? 'Noti ' + Core.formatNoti(job.notiNo) : '', repairerText(job)].filter(Boolean).join(' · ')));
      var label = el('label', 'choice');
      var tick = document.createElement('input');
      tick.type = 'checkbox';
      label.appendChild(tick);
      label.appendChild(el('span', '', 'ยืนยันว่าซ่อมเสร็จจริง'));
      sheet.appendChild(label);
      var error = el('p', 'error hidden');
      sheet.appendChild(error);
      var ok = actionButton('primary', 'ยืนยัน ปิดงาน', function () {
        if (!tick.checked) {
          error.textContent = 'ติ๊ก "ยืนยันว่าซ่อมเสร็จจริง" ก่อนปิดงาน';
          error.classList.remove('hidden');
          return;
        }
        sheetSubmit(ok, 'กำลังปิดงาน…', error, function () { return api('closeJob', { jobId: job.jobId, checked: true }); },
          function () { close(); showTodo(me, 'ปิดงาน ' + job.jobId + ' แล้ว'); });
      });
      sheet.appendChild(ok);
      sheet.appendChild(actionButton('', 'ยกเลิก', close));
    });
  }

  // ข้อความเตือนในแผ่นส่งกลับ (สเปกข้อ 50): บอกช่างด้วย และ reject Noti ใน SAP
  // สเปกให้แผนกที่ใช้โปรแกรมช่วยเปิด Noti ไม่ต้องเห็น "reject Noti" แต่โปรแกรมยัง reject ให้ไม่ได้ (sap-helper 18)
  // จึงเตือนทุกแผนกไปก่อน · ใบ 18 เสร็จแล้วค่อยตัดออกสำหรับแผนกที่ Core.usesHelper
  function sendBackWarning(selfFix) {
    if (selfFix) return 'งานกลับไปรอเปิด Noti · ผู้แจ้งแก้ใหม่ได้ หรือเปิด Noti ส่งช่าง';
    return 'บอกช่างด้วย และ reject Noti ใน SAP · งานกลับไปรอซ่อมพร้อมป้าย "ส่งกลับ"';
  }

  // ส่งกลับจากรายการ: บังคับเหตุผล (sendBack ตรวจซ้ำ)
  function sendBackSheet(me, data, job) {
    openSheet(function (sheet, close) {
      sheet.appendChild(el('h2', '', job.selfFix ? 'ส่งกลับ' : 'ส่งกลับให้ช่าง'));
      sheet.appendChild(el('p', 'muted', job.title + ' · ' + job.jobId));
      var form = el('form');
      form.noValidate = true;
      var reason = '';
      textArea(form, 'reason', 'ยังไม่เรียบร้อยตรงไหน (บังคับ)', 'เช่น ยังมีน้ำซึมที่ข้อต่อด้านล่าง', '', function (text) { reason = text; });
      sheet.appendChild(form);
      sheet.appendChild(el('p', 'warning', sendBackWarning(job.selfFix)));
      var error = el('p', 'error hidden');
      sheet.appendChild(error);
      var ok = actionButton('primary', 'ส่งกลับ', function () {
        var fields = reason.trim() ? {} : { reason: 'กรุณาบอกว่ายังไม่เรียบร้อยตรงไหน' };
        showFieldErrors(form, fields);
        if (fields.reason) return;
        sheetSubmit(ok, 'กำลังส่ง…', error, function () { return api('sendBack', { jobId: job.jobId, reason: reason.trim() }); },
          function () { close(); showTodo(me, 'ส่ง ' + job.jobId + ' กลับแล้ว'); });
      });
      form.addEventListener('submit', function (event) { event.preventDefault(); ok.click(); });
      sheet.appendChild(ok);
      sheet.appendChild(actionButton('', 'ยกเลิก', close));
    });
  }

  // ---------- คิวงาน (ใบงาน 10, 13, 14) และงานทั้งหมด (ใบงาน 15) ----------

  var QUEUE_TITLE = { noti: 'รอเปิด Noti', close: 'รอปิดงาน', repair: 'งานรอซ่อม', assess: 'รอประเมิน' };
  var QUEUE_EMPTY = { noti: 'ไม่มีงานรอเปิด Noti', close: 'ไม่มีงานรอปิด', repair: 'ไม่มีงานรอซ่อม', assess: 'ไม่มีงานที่คุณต้องประเมิน' };

  function showQueue(me, view, notice) {
    loading(QUEUE_TITLE[view]);
    api('listJobs', { view: view })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        renderQueue(me, view, res.data, notice, '');
      })
      .catch(function () { showError('โหลดรายการไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  // area คือรหัสพื้นที่ที่กรองอยู่ (คิวรอซ่อม) ว่าง = ทุกพื้นที่
  // asTodo: คิวนี้แสดงเป็นหน้า "งานที่ต้องทำ" (ช่าง · app-simplify 04) ชื่อหน้า ปุ่มโหลดใหม่ และปุ่มกลับเป็นของหน้านั้น
  function renderQueue(me, view, data, notice, area, asTodo) {
    var title = asTodo ? 'งานที่ต้องทำ' : QUEUE_TITLE[view];
    var reload = asTodo ? function (n) { showTodo(me, n); } : function (n) { showQueue(me, view, n); };
    var main = screen(title);
    if (notice) main.appendChild(el('p', 'success', notice));
    var jobs = data.jobs;
    var shown = jobs;
    if (view === 'repair' && jobs.length) {
      var seen = {};
      var areas = [{ code: '', text: 'ทุกพื้นที่' }];
      jobs.forEach(function (j) {
        if (!seen[j.areaCode]) { seen[j.areaCode] = true; areas.push({ code: j.areaCode, text: j.areaName || '-' }); }
      });
      var bar = el('div', 'chips filters');
      areas.forEach(function (a) {
        var chip = el('button', 'chip', a.text);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(a.code === area));
        chip.addEventListener('click', function () { renderQueue(me, view, data, null, a.code, asTodo); });
        bar.appendChild(chip);
      });
      main.appendChild(bar);
      if (area) shown = jobs.filter(function (j) { return j.areaCode === area; });
    }
    var card = el('section', 'card');
    var head = el('div', 'card-head');
    // จป: คิวรอเปิด Noti/รอปิดงานเป็นของแผนกตัวเอง (หัวหน้ากะ) · คิวรอประเมินทุกแผนก
    // หัวหน้าแผนกเห็นเฉพาะงานแผนกตัวเองทุกคิว (แก้ 4 พ.ย. 2026)
    var ownDept = me.role === 'LEAD' || me.role === 'DEPT_HEAD' || (me.role === 'SAFETY' && view !== 'assess');
    var scope = ownDept ? me.department : 'ทุกแผนก';
    head.appendChild(el('h1', '', title + ' · ' + scope + ' (' + shown.length + ')'));
    head.appendChild(actionButton('small', 'โหลดใหม่', function () { reload(); }));
    card.appendChild(head);
    if (!shown.length) card.appendChild(el('p', asTodo && !area ? 'todo-done' : 'muted', asTodo && !area ? 'วันนี้ไม่มีงานรอคุณ ✓' : QUEUE_EMPTY[view]));
    var nav = { label: '‹ ' + title, go: reload };
    shown.forEach(function (job) {
      var item = el('button', 'qcard');
      item.type = 'button';
      item.appendChild(job.thumb ? thumbImage(job.jobId, job.thumb) : el('div', 'thumb'));
      var info = el('div', 'qinfo');
      var top = el('div', 'job-head');
      top.appendChild(el('strong', '', job.title));
      top.appendChild(listBadge(job));
      info.appendChild(top);
      info.appendChild(el('small', 'muted', [job.areaName, job.locationDetail].filter(Boolean).join(' · ')));
      var meta = view === 'close'
        ? 'ซ่อมเสร็จ ' + Core.ageText(job.repairedAt || job.since, data.now) + 'ก่อน' + (job.repairedBy ? (job.selfFix ? ' · แก้เองโดย ' : ' · ช่าง ') + job.repairedBy : '')
        : [job.reporterName, 'แจ้งมา ' + Core.ageText(job.createdAt, data.now)].filter(Boolean).join(' · ');
      info.appendChild(el('small', 'muted', (ownDept ? '' : job.department + ' · ') + meta));
      if (job.followUp) info.appendChild(followUpBadges(job.followUp));
      if (job.impact) info.appendChild(impactBadges(job.impact));
      var confirm = view === 'close' && confirmBadge(job);
      if (confirm) info.appendChild(confirm);
      item.appendChild(info);
      item.addEventListener('click', function () {
        if (view === 'noti') openNotiForm(me, job.jobId, nav);
        else showJob(me, job.jobId, nav);
      });
      card.appendChild(item);
    });
    main.appendChild(card);
  }

  // ตัวกรองสถานะของหน้างานทั้งหมด (เริ่มต้น "ยังไม่จบ") ช่องที่ 3 คือเงื่อนไขเพิ่ม (ไม่มี = กรองแค่สถานะ)
  var ALL_FILTERS = [
    ['ยังไม่จบ', Core.OPEN_STATUSES],
    ['รอเปิด Noti', ['PENDING_NOTI']],
    ['กำลังซ่อม', ['IN_REPAIR']],
    // ใบงาน 21: งานที่หัวหน้ากะต้องไปตาม
    ['รอคำตอบ', ['IN_REPAIR'], function (j) { return Boolean(j.followUp && j.followUp.state === 'AWAITING'); }],
    ['รอปิดงาน', ['REPAIRED']],
    ['ปิดงาน', ['CLOSED']],
    ['ยกเลิก', ['CANCELLED']],
    ['ทุกสถานะ', null],
  ];

  function showAllJobs(me, filters) {
    loading('งานทั้งหมด');
    api('listJobs', { view: 'all' })
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        renderAllJobs(me, res.data, filters || { status: 0, department: '', area: '' });
      })
      .catch(function () { showError('โหลดงานทั้งหมดไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  function renderAllJobs(me, data, filters) {
    var main = screen('งานทั้งหมด');
    var rerender = function () { renderAllJobs(me, data, filters); };
    var bar = el('div', 'filter-row');
    bar.appendChild(filterSelect(ALL_FILTERS.map(function (f, i) { return [String(i), f[0]]; }), String(filters.status), function (v) {
      filters.status = Number(v);
      rerender();
    }));
    // หัวหน้ากะและหัวหน้าแผนกเห็นเฉพาะแผนกตัวเอง จึงไม่มีตัวกรองแผนก
    if (me.role !== 'LEAD' && me.role !== 'DEPT_HEAD') {
      var depts = unique(data.jobs.map(function (j) { return j.department; }).filter(Boolean)).sort();
      bar.appendChild(filterSelect([['', 'ทุกแผนก']].concat(depts.map(function (d) { return [d, d]; })), filters.department, function (v) {
        filters.department = v;
        rerender();
      }));
    }
    var areaNames = {};
    data.jobs.forEach(function (j) { areaNames[j.areaCode] = j.areaName || '-'; });
    bar.appendChild(filterSelect([['', 'ทุกพื้นที่']].concat(Object.keys(areaNames).map(function (c) { return [c, areaNames[c]]; })), filters.area, function (v) {
      filters.area = v;
      rerender();
    }));
    main.appendChild(bar);

    var statuses = ALL_FILTERS[filters.status][1];
    var extra = ALL_FILTERS[filters.status][2];
    var shown = data.jobs.filter(function (j) {
      return (!statuses || statuses.indexOf(j.status) >= 0) && (!extra || extra(j)) &&
        (!filters.department || j.department === filters.department) &&
        (!filters.area || j.areaCode === filters.area);
    });
    var card = el('section', 'card');
    var head = el('div', 'card-head');
    head.appendChild(el('h1', '', 'งานทั้งหมด (' + shown.length + ')'));
    head.appendChild(actionButton('small', 'โหลดใหม่', function () { showAllJobs(me, filters); }));
    card.appendChild(head);
    if (!shown.length) card.appendChild(el('p', 'muted', 'ไม่มีงานในกลุ่มนี้'));
    var nav = { label: '‹ งานทั้งหมด', go: function () { showAllJobs(me, filters); } };
    shown.forEach(function (job) { card.appendChild(jobRow(me, job, data.now, nav)); });
    main.appendChild(card);
  }

  // งาน 1 แถวในงานทั้งหมดและภาพรวม: ชื่อ ป้ายสถานะ แผนก (ถ้าดูหลายแผนก) พื้นที่ อายุงาน ป้ายการตามและผลกระทบ
  function jobRow(me, job, now, nav) {
    var item = el('button', 'job');
    item.type = 'button';
    item.addEventListener('click', function () { showJob(me, job.jobId, nav); });
    var top = el('div', 'job-head');
    top.appendChild(el('strong', '', job.title));
    top.appendChild(listBadge(job, true));
    item.appendChild(top);
    var parts = me.role === 'LEAD' || me.role === 'DEPT_HEAD' ? [] : [job.department];
    item.appendChild(el('small', 'muted', parts.concat([job.areaName, Core.ageText(job.createdAt, now)]).filter(Boolean).join(' · ')));
    if (job.followUp) item.appendChild(followUpBadges(job.followUp));
    if (job.impact) item.appendChild(impactBadges(job.impact));
    item.appendChild(el('small', 'muted', job.jobId));
    return item;
  }

  // ---------- ภาพรวม (app-simplify 05 · สเปกข้อ 26–28 · mockup ฉบับ 3) ----------
  // ตัวเลข 4 ช่อง กดแล้วเห็นรายการงานชุดนั้นด้านล่าง พร้อมตัวกรองแผนกและพื้นที่ · ปุ่มล้างกลับไปไม่เลือกช่อง
  // ข้อมูลโหลดครั้งเดียว (คำสั่ง overview) กดช่องหรือเปลี่ยนตัวกรองไม่โหลดใหม่

  var OVERVIEW_ROLES = ['PLANNER', 'DIRECTOR', 'ADMIN', 'DEPT_HEAD'];
  var TILE_STYLE = { overdue: 'err', urgent: 'warn' };

  // view = { tile: รหัสช่องที่กด ('' = ไม่ได้กด), department, area }
  function showOverview(me, view) {
    loading('ภาพรวม');
    api('overview')
      .then(function (res) {
        if (!res.ok) return showError(res.error.message);
        renderOverview(me, res.data, view || { tile: '', department: '', area: '' });
      })
      .catch(function () { showError('โหลดภาพรวมไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
  }

  function renderOverview(me, data, view) {
    var main = screen('ภาพรวม');
    var rerender = function () { renderOverview(me, data, view); };
    var all = !data.scope && me.role !== 'DEPT_HEAD';
    var card = el('section', 'card');
    var head = el('div', 'card-head');
    head.appendChild(el('h1', '', 'ภาพรวม · ' + (all ? 'ทุกแผนก' : data.scope || 'ไม่มีแผนก')));
    head.appendChild(actionButton('small', 'โหลดใหม่', function () { showOverview(me, view); }));
    card.appendChild(head);
    var tiles = el('div', 'tiles');
    data.tiles.forEach(function (t) {
      var button = el('button', 'tile' + (TILE_STYLE[t.code] ? ' ' + TILE_STYLE[t.code] : ''));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(view.tile === t.code));
      button.appendChild(el('b', '', String(t.count)));
      button.appendChild(el('span', '', t.label));
      button.addEventListener('click', function () {
        view.tile = view.tile === t.code ? '' : t.code;
        // ตัวเลือกแผนกและพื้นที่สร้างจากงานในช่องที่กด ค่าที่เลือกไว้จากช่องก่อนอาจไม่มีในช่องใหม่
        view.department = '';
        view.area = '';
        rerender();
      });
      tiles.appendChild(button);
    });
    card.appendChild(tiles);
    // แยกตามแผนก (ดูทุกแผนกเท่านั้น)
    if (all) {
      data.departments.forEach(function (d) {
        var row = el('div', 'row');
        row.appendChild(el('span', '', d.department));
        row.appendChild(el('span', '', 'ยังไม่จบ ' + d.open + ' · เกิน ' + d.overdue));
        card.appendChild(row);
      });
    }
    if (!view.tile) card.appendChild(el('p', 'muted', 'กดตัวเลขเพื่อดูรายการงาน'));
    main.appendChild(card);
    if (!view.tile) return;

    var picked = data.tiles.filter(function (t) { return t.code === view.tile; })[0];
    var inTile = data.jobs.filter(function (j) { return picked.jobIds.indexOf(j.jobId) >= 0; });
    var list = el('section', 'card');
    var bar = el('div', 'filter-row');
    // งานที่ไม่มีแผนกนับเป็น "-" (ตรงกับแถวแยกตามแผนก) จึงกรองได้ด้วย
    var deptOf = function (j) { return j.department || '-'; };
    if (all) {
      var depts = unique(inTile.map(deptOf)).sort();
      bar.appendChild(filterSelect([['', 'ทุกแผนก']].concat(depts.map(function (d) { return [d, d]; })), view.department, function (v) {
        view.department = v;
        rerender();
      }));
    }
    var areaNames = {};
    inTile.forEach(function (j) { areaNames[j.areaCode] = j.areaName || '-'; });
    bar.appendChild(filterSelect([['', 'ทุกพื้นที่']].concat(Object.keys(areaNames).map(function (c) { return [c, areaNames[c]]; })), view.area, function (v) {
      view.area = v;
      rerender();
    }));
    var shown = inTile.filter(function (j) {
      return (!view.department || deptOf(j) === view.department) && (!view.area || j.areaCode === view.area);
    });
    var listHead = el('div', 'card-head');
    listHead.appendChild(el('h1', '', picked.label + ' (' + shown.length + ')'));
    listHead.appendChild(actionButton('small', '✕ ล้าง', function () {
      view.tile = '';
      view.department = '';
      view.area = '';
      rerender();
    }));
    list.appendChild(listHead);
    list.appendChild(bar);
    if (!shown.length) list.appendChild(el('p', 'muted', 'ไม่มีงานในกลุ่มนี้'));
    var nav = { label: '‹ ภาพรวม', go: function () { showOverview(me, view); } };
    shown.forEach(function (job) { list.appendChild(jobRow(me, job, data.now, nav)); });
    main.appendChild(list);
  }

  function filterSelect(options, value, onChange) {
    var node = document.createElement('select');
    options.forEach(function (o) {
      var option = el('option', '', o[1]);
      option.value = o[0];
      option.selected = o[0] === value;
      node.appendChild(option);
    });
    node.addEventListener('change', function () { onChange(node.value); });
    return node;
  }

  function unique(values) {
    return values.filter(function (v, i) { return values.indexOf(v) === i; });
  }

  // รูปจาก Drive ผ่าน API (รูปไม่มีลิงก์สาธารณะ) จำไว้ในหน้า เปิดซ้ำไม่โหลดใหม่
  // ขอพร้อมกันไม่เกิน PHOTO_PARALLEL รูป: Apps Script รับคำขอพร้อมกันได้ 30 คำขอต่อบัญชี และทุกคนใช้บัญชีโปรเจกต์บัญชีเดียว
  // (เดิมรายการ 20 งานยิงขอรูปพร้อมกัน 20–40 คำขอ) · รูปเรียงตามหน้าจอ บนสุดได้ก่อน
  // รูปที่ยังไม่เริ่มโหลดแล้วช่องรูปหลุดจากหน้าไปแล้ว (ผู้ใช้เปลี่ยนหน้า) ข้ามไป รูปของหน้าใหม่ไม่ต้องรอ · กลับมาหน้าเดิมขอใหม่ได้
  var PHOTO_PARALLEL = 3;
  var photoCache = {};
  var photoQueue = [];
  var photoActive = 0;

  // cell = ช่องที่รอรูปนี้ ใช้ดูว่ายังอยู่ในหน้าไหม (หลายช่องรอรูปเดียวกันได้)
  function loadPhoto(jobId, fileId, cell) {
    var entry = photoCache[fileId];
    if (!entry) {
      entry = { jobId: jobId, fileId: fileId, cells: [], queued: true };
      entry.promise = new Promise(function (resolve, reject) {
        entry.resolve = resolve;
        entry.reject = reject;
      });
      photoCache[fileId] = entry;
      photoQueue.push(entry);
      // เริ่มหลังหน้าวาดเสร็จ (ช่องรูปถูกใส่ในหน้าแล้ว จึงรู้ว่าช่องไหนหลุดจากหน้า)
      setTimeout(pumpPhotos, 0);
    }
    // จำช่องเฉพาะตอนรอคิว (เริ่มโหลดแล้วไม่ต้องดูอีก และไม่เก็บช่องของหน้าเก่าไว้ในหน่วยความจำ)
    if (cell && entry.queued) entry.cells.push(cell);
    return entry.promise;
  }

  function pumpPhotos() {
    while (photoActive < PHOTO_PARALLEL && photoQueue.length) {
      var entry = photoQueue.shift();
      var shown = !entry.cells.length || entry.cells.some(function (c) { return c.isConnected !== false; });
      entry.queued = false;
      entry.cells = [];
      if (!shown) {
        delete photoCache[entry.fileId];
        entry.reject(new Error('ไม่อยู่ในหน้าแล้ว'));
        continue;
      }
      photoActive++;
      fetchPhoto(entry);
    }
  }

  function fetchPhoto(entry) {
    api('jobPhoto', { jobId: entry.jobId, fileId: entry.fileId })
      .then(function (res) {
        if (!res.ok) throw new Error(res.error.message);
        entry.resolve(res.data.photo);
      })
      .catch(function (err) {
        // โหลดไม่สำเร็จไม่จำไว้ เปิดหน้าใหม่แล้วลองอีกครั้งได้
        delete photoCache[entry.fileId];
        entry.reject(err);
      })
      .then(function () {
        photoActive--;
        pumpPhotos();
      });
  }

  // รูปย่อในรายการ (โหลดทีหลัง) zoom = แตะดูเต็มจอได้
  function thumbImage(jobId, fileId, zoom) {
    var cell = el('div', 'thumb loading');
    loadPhoto(jobId, fileId, cell)
      .then(function (src) {
        cell.classList.remove('loading');
        var img = el('img');
        img.src = src;
        img.alt = '';
        cell.appendChild(img);
        if (zoom) cell.addEventListener('click', function () { showPhoto(src); });
      })
      .catch(function () { cell.classList.remove('loading'); });
    return cell;
  }

  // กลุ่มรูป 1 กลุ่ม ขอรูปทีละรูปผ่าน API (รูปใน Drive ไม่มีลิงก์สาธารณะ)
  function photoGroup(jobId, title, ids) {
    var box = el('div', 'photo-group');
    box.appendChild(el('span', 'field-label', title));
    var grid = el('div', 'thumbs');
    ids.forEach(function (fileId, i) {
      var cell = el('button', 'thumb loading');
      cell.type = 'button';
      cell.setAttribute('aria-label', title + ' รูปที่ ' + (i + 1));
      grid.appendChild(cell);
      loadPhoto(jobId, fileId, cell)
        .then(function (src) {
          cell.classList.remove('loading');
          var img = el('img');
          img.src = src;
          img.alt = '';
          cell.appendChild(img);
          cell.addEventListener('click', function () { showPhoto(src); });
        })
        .catch(function () { cell.classList.remove('loading'); cell.textContent = 'โหลดไม่ได้'; });
    });
    if (!ids.length) grid.appendChild(el('p', 'muted', 'ไม่มีรูป'));
    box.appendChild(grid);
    return box;
  }

  // ดูรูปเต็มจอ แตะที่ไหนก็ปิด
  function showPhoto(src) {
    var overlay = el('div', 'photo-full');
    var img = el('img');
    img.src = src;
    img.alt = '';
    overlay.appendChild(img);
    var close = el('button', 'small', 'ปิด');
    close.type = 'button';
    overlay.appendChild(close);
    overlay.addEventListener('click', function () { overlay.remove(); });
    document.body.appendChild(overlay);
  }

  // "2026-10-28 08:05:00" → "28/10 08:05"
  function shortTime(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(value || ''));
    return m ? m[3] + '/' + m[2] + ' ' + m[4] + ':' + m[5] : String(value || '');
  }

  function route(me) {
    var params = new URLSearchParams(window.location.search);
    var page = params.get('page') || '';
    // sap-helper 24: ป้าย QR ทดลอง = แจ้งงานแบบแขกทันที ไม่ถามลงทะเบียน (ใครสแกนก็เป็นแขก)
    if (params.get('guest') === '1') return showNewJob(me, true);
    if (me.status === 'NOT_REGISTERED' || me.status === 'REJECTED') {
      return api('listDepartments')
        .then(function (res) {
          if (!res.ok) return showError(res.error.message);
          showRegister(me, res.data.departments);
        })
        .catch(function () { showError('โหลดรายชื่อแผนกไม่สำเร็จ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่'); });
    }
    if (me.status === 'PENDING') return showStatus(me, 'แอดมินจะอนุมัติให้เร็วที่สุด เมื่ออนุมัติแล้วเมนูในแชทจะเปลี่ยนตามโรล');
    if (me.status === 'DISABLED') return showStatus(me, 'ติดต่อแอดมินถ้าคิดว่าเป็นความผิดพลาด');
    if (page === 'register') return showStatus(me, 'คุณลงทะเบียนและได้รับอนุมัติแล้ว');
    // แอปใช้ง่าย 11: ปุ่มเมนู "จัดการ" (แท็บ ?tab=users|pc|sap) · ลิงก์เก่า users และ devices ยังเปิดแท็บเดิมได้
    if (page === 'manage' || page === 'users') {
      if (me.role === 'ADMIN') return showManage(me, page === 'users' ? 'users' : params.get('tab'));
      return showError('หน้านี้สำหรับแอดมินเท่านั้น');
    }
    // sap-helper 12: QR บนหน้าต่างโปรแกรม "เปิด Noti" ที่คอมยังไม่ได้ผูก
    if (page === 'pair-pc') {
      if (me.role === 'ADMIN') return showPairPc(me, params.get('code') || '');
      return showError('QR นี้ใช้ผูกคอมกับระบบ ให้แอดมินเป็นคนสแกน');
    }
    // sap-helper 13: QR บนหน้าต่างโปรแกรมเมื่อ User SAP ที่ล็อกอินยังไม่ผูกกับใคร
    if (page === 'pair-sap') {
      if (Core.SAP_USER_ROLES.indexOf(me.role) >= 0) return showPairSap(me, params.get('code') || '');
      return showError('QR นี้ใช้ผูก User SAP กับหัวหน้ากะ จป หรือแอดมิน ให้เจ้าของ User SAP เป็นคนสแกน');
    }
    if (page === 'devices') {
      if (me.role === 'ADMIN') return showDevices(me, 'pc');
      return showError('หน้านี้สำหรับแอดมินเท่านั้น');
    }
    if (page === 'new') {
      if (Core.REPORTER_ROLES.indexOf(me.role) >= 0) return showNewJob(me);
      // บอกทางไปต่อ คนที่สแกนป้าย QR หน้างานจะได้ไม่คิดว่าป้ายเสีย
      return showError('ช่าง Planner หัวหน้าแผนก และ ผอ. แจ้งงานในระบบไม่ได้ ให้บอกพนักงานหรือหัวหน้ากะในโซนนี้แจ้งแทน');
    }
    if (page === 'scan') return showScan(me);
    if (page === 'my') return showMyJobs(me);
    if (page === 'job') return showJob(me, params.get('id'));
    // app-simplify 02: ลิงก์คิวเก่า (เมนูและการ์ดเก่า) ของโรลที่มีหน้างานที่ต้องทำ พาไปหน้านั้น (ช่าง: คิวรอซ่อม · ใบ 04)
    if (page === 'todo' || (page.indexOf('queue-') === 0 && todoReplaces(me, page.slice(6)))) {
      if (hasTodo(me)) return showTodo(me);
      // พนักงาน: งานที่รอยืนยันอยู่บนสุดของหน้างานของฉัน
      if (me.role === 'STAFF') return showMyJobs(me);
      return showError('หน้านี้ยังไม่เปิดให้โรลของคุณ ใช้ปุ่มในเมนูแชทแทน');
    }
    if (page === 'queue-noti' || page === 'queue-close') {
      if (Core.LEAD_ROLES.indexOf(me.role) >= 0 || me.role === 'ADMIN') return showQueue(me, page.slice(6));
      return showError('หน้านี้สำหรับหัวหน้ากะ จป และแอดมิน');
    }
    if (page === 'queue-repair') {
      if (['TECH', 'PLANNER', 'ADMIN'].indexOf(me.role) >= 0) return showQueue(me, 'repair');
      return showError('หน้านี้สำหรับช่าง Planner และแอดมิน');
    }
    if (page === 'queue-assess') {
      if (['SAFETY', 'DEPT_HEAD', 'ADMIN'].indexOf(me.role) >= 0) return showQueue(me, 'assess');
      return showError('หน้านี้สำหรับ จป หัวหน้าแผนก และแอดมิน');
    }
    if (page === 'overview') {
      if (OVERVIEW_ROLES.indexOf(me.role) >= 0) return showOverview(me);
      return showError('หน้าภาพรวมสำหรับ Planner ผอ. หัวหน้าแผนก และแอดมิน');
    }
    if (page === 'all') {
      if (me.role !== 'STAFF') return showAllJobs(me);
      return showError('หน้านี้สำหรับหัวหน้ากะ Planner ช่าง และแอดมิน');
    }
    if (page) return showStatus(me, 'ไม่พบหน้านี้');
    return showStatus(me);
  }

  // ลายเซ็นผู้ทำและเลขรุ่น ตัวเล็กสีจางล่างสุดทุกหน้า (docs/design/UI.md)
  // ---------- สแกนป้าย (app-simplify 08) ----------
  // เปิดหน้าสแกนของ LINE (liff.scanCodeV2 · ต้องเปิด Scan QR ในแท็บ LIFF ของ LINE Developers และขนาดหน้าต่าง Full · iOS 14.3 ขึ้นไป)
  // สแกนได้ = ไปหน้าที่ QR บอก · สแกนไม่ได้หรือยกเลิก = บอกให้ใช้กล้องมือถือ

  function showScan(me) {
    loading('สแกนป้าย');
    if (typeof liff.scanCodeV2 !== 'function') return scanFallback(me, 'มือถือเครื่องนี้สแกนในแอปไม่ได้', true);
    var opened;
    try {
      opened = liff.scanCodeV2();
    } catch (e) {
      return scanFallback(me, 'เปิดหน้าสแกนไม่ได้');
    }
    opened.then(function (res) {
      var value = res && res.value;
      if (!value) return scanFallback(me, 'ยังไม่ได้สแกน');
      var target = Core.readQr(value, CONFIG.LIFF_ID);
      if (!target) return scanFallback(me, 'QR นี้ไม่ใช่ป้ายของระบบแจ้งซ่อม');
      goTo(me, target);
    }).catch(function () { scanFallback(me, 'เปิดหน้าสแกนไม่ได้'); });
  }

  // noRetry = เครื่องสแกนไม่ได้เลย ไม่มีปุ่มสแกนอีกครั้ง
  function scanFallback(me, message, noRetry) {
    var main = screen('สแกนป้าย');
    var card = el('section', 'card');
    card.appendChild(el('h1', '', 'สแกนป้าย'));
    card.appendChild(el('p', 'warning', message));
    card.appendChild(el('p', '', 'ใช้กล้องมือถือส่องป้ายแทนได้ แล้วแตะลิงก์ที่ขึ้นมา'));
    if (!noRetry) card.appendChild(actionButton('primary', 'สแกนอีกครั้ง', function () { showScan(me); }));
    main.appendChild(card);
  }

  // ไปหน้าที่ QR บอก: เปลี่ยนที่อยู่หน้าแล้วเลือกหน้าใหม่ (สิทธิ์ตามโรลตรวจใน route เหมือนเปิดจากลิงก์)
  function goTo(me, target) {
    var params = new URLSearchParams(window.location.search);
    ['page', 'loc', 'code', 'guest'].forEach(function (k) { params.delete(k); });
    Object.keys(target).forEach(function (k) { params.set(k, target[k]); });
    window.history.replaceState(null, '', window.location.pathname + '?' + params.toString());
    route(me);
  }

  // เลขรุ่นใช้ถามผู้ใช้ว่ามือถือเปิดแอปรุ่นล่าสุดหรือยัง (ความผิดพลาดข้อ 7)
  function showSignature() {
    var footer = document.getElementById('signature');
    if (footer) footer.textContent = 'v1.0 · รุ่น ' + (CONFIG.BUILD || 'dev') + ' · ออกแบบและพัฒนาโดย JABB';
  }

  // เริ่มต้น: เปิด LIFF → ล็อกอินถ้าเปิดนอก LINE → เรียก me → เลือกหน้า
  function start() {
    showSignature();
    if (!CONFIG.LIFF_ID || !CONFIG.API_URL) {
      showError('ยังตั้งค่าแอปไม่ครบ (LIFF_ID หรือ API_URL ใน config.js)');
      return;
    }
    liff.init({ liffId: CONFIG.LIFF_ID })
      .then(function () {
        if (!liff.isLoggedIn()) {
          liff.login({ redirectUri: window.location.href });
          return null;
        }
        prefetchPage();
        return api('me');
      })
      .then(function (res) {
        if (!res) return;
        if (!res.ok) {
          showError(res.error.message);
          return;
        }
        route(res.data);
      })
      .catch(function (err) {
        showError('เชื่อมต่อไม่สำเร็จ: ' + (err && err.message ? err.message : err));
      });
  }

  start();
})();
