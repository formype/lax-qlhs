import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch
} from 'firebase/firestore';
import { db, COLLECTIONS } from './firebase';
import { sanitizeText } from './sanitizer';

export const IC3_DAY_LIST = [
  { key: 'thu2', label: 'Thứ hai', shortLabel: 'Thứ 2' },
  { key: 'thu3', label: 'Thứ ba', shortLabel: 'Thứ 3' },
  { key: 'thu4', label: 'Thứ tư', shortLabel: 'Thứ 4' },
  { key: 'thu5', label: 'Thứ năm', shortLabel: 'Thứ 5' },
  { key: 'thu6', label: 'Thứ sáu', shortLabel: 'Thứ 6' }
];

export const IC3_PERIOD_KEYS = [
  { key: 'tiet1', label: 'Tiết 1' },
  { key: 'tiet2', label: 'Tiết 2' },
  { key: 'tiet3', label: 'Tiết 3' }
];

export const DEFAULT_IC3_VIEWER_NAMES = [
  'Tào Võ Hiền Nhân',
  'Dương Bửu Hòa',
  'Lê Hoàng Sơn',
  'Phạm Thị Quyên',
  'Âu Nhất Tâm'
];

export const IC3_EDITOR_NAME = 'Tào Võ Hiền Nhân';

/**
 * Normalize person names with NFC + old/new Vietnamese tone placement equivalence
 * (e.g. "Dương Bửu Hoà" === "Dương Bửu Hòa").
 */
export const normalizePersonName = (value) => {
  const tonePairs = [
    ['oà', 'òa'],
    ['oá', 'óa'],
    ['oả', 'ỏa'],
    ['oã', 'õa'],
    ['oạ', 'ọa'],
    ['oè', 'òe'],
    ['oé', 'óe'],
    ['oẻ', 'ỏe'],
    ['oẽ', 'õe'],
    ['oẹ', 'ọe'],
    ['uỳ', 'ùy'],
    ['uý', 'úy'],
    ['uỷ', 'ủy'],
    ['uỹ', 'ũy'],
    ['uỵ', 'ụy']
  ];
  let out = String(value || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  tonePairs.forEach(([oldTone, newTone]) => {
    out = out.replaceAll(oldTone, newTone);
  });
  return out;
};

/**
 * Determine whether the given user is allowed to view the TKB IC3 page.
 */
export const canViewIc3Schedule = (user, accessConfig = null) => {
  if (!user) return false;
  if (user.role?.includes('vip-admin')) return true;

  const userId = user.id || '';
  const normName = normalizePersonName(user.fullName || user.username || '');

  const revokedUserIds = accessConfig?.revokedUserIds || [];
  if (userId && revokedUserIds.includes(userId)) {
    return false;
  }

  const revokedNames = accessConfig?.revokedNames || [];
  if (normName && revokedNames.some((n) => normalizePersonName(n) === normName)) {
    return false;
  }

  const allowedUserIds = accessConfig?.allowedUserIds || [];
  if (userId && allowedUserIds.includes(userId)) {
    return true;
  }

  const allowedNames = accessConfig?.allowedNames || [];
  if (normName && allowedNames.some((n) => normalizePersonName(n) === normName)) {
    return true;
  }

  return Boolean(
    normName && DEFAULT_IC3_VIEWER_NAMES.some((n) => normalizePersonName(n) === normName)
  );
};

/**
 * Determine whether the given user is allowed to create/edit/delete IC3 schedule data.
 * Only vip-admin and Tào Võ Hiền Nhân can modify the IC3 timetable.
 */
export const canEditIc3Schedule = (user) => {
  if (!user) return false;
  if (user.role?.includes('vip-admin')) return true;
  const normName = normalizePersonName(user.fullName || user.username || '');
  return normName === normalizePersonName(IC3_EDITOR_NAME);
};

export const DEFAULT_IC3_META = {
  title: 'THỜI KHÓA BIỂU IC3',
  effectiveDate: 'Chương trình liên kết • Phòng Tin học 1 & Phòng Tin học 3'
};

const emptyDay = () => ({
  tiet1: null,
  tiet2: null,
  tiet3: null,
  note: ''
});

const slot = (ic3Class, regularClass, room) => ({
  ic3Class,
  regularClass,
  room
});

export const DEFAULT_IC3_TEACHERS = [
  {
    id: 'ic3_teacher_1',
    order: 1,
    teacherName: 'Tào Võ Hiền Nhân',
    days: {
      thu2: {
        tiet1: slot('7-IC3-01', 'Lớp 7/1', 'Phòng Tin học 3'),
        tiet2: slot('7-IC3-01', 'Lớp 7/1', 'Phòng Tin học 3'),
        tiet3: null,
        note: ''
      },
      thu3: {
        tiet1: null,
        tiet2: slot('7-IC3-06', 'Lớp 7/7', 'Phòng Tin học 3'),
        tiet3: slot('7-IC3-06', 'Lớp 7/7', 'Phòng Tin học 3'),
        note: ''
      },
      thu4: emptyDay(),
      thu5: {
        tiet1: null,
        tiet2: slot('7-IC3-02', 'Lớp 7/2', 'Phòng Tin học 3'),
        tiet3: slot('7-IC3-02', 'Lớp 7/2', 'Phòng Tin học 3'),
        note: ''
      },
      thu6: emptyDay()
    }
  },
  {
    id: 'ic3_teacher_2',
    order: 2,
    teacherName: 'Dương Bửu Hòa',
    days: {
      thu2: {
        tiet1: slot('7-IC3-05', 'Lớp 7/5', 'Phòng Tin học 1'),
        tiet2: slot('7-IC3-05', 'Lớp 7/5', 'Phòng Tin học 1'),
        tiet3: null,
        note: ''
      },
      thu3: emptyDay(),
      thu4: {
        tiet1: slot('8-IC3-02', 'Lớp 8/2 + 8/5', 'Phòng Tin học 3'),
        tiet2: slot('8-IC3-02', 'Lớp 8/2 + 8/5', 'Phòng Tin học 3'),
        tiet3: null,
        note: ''
      },
      thu5: {
        tiet1: slot('6-IC3-02', 'Lớp 6/2 + 6/5', 'Phòng Tin học 3'),
        tiet2: slot('6-IC3-02', 'Lớp 6/2 + 6/5', 'Phòng Tin học 3'),
        tiet3: null,
        note: ''
      },
      thu6: emptyDay()
    }
  },
  {
    id: 'ic3_teacher_3',
    order: 3,
    teacherName: 'Phạm Thị Quyên',
    days: {
      thu2: {
        tiet1: null,
        tiet2: null,
        tiet3: slot('6-IC3-01', 'Lớp 6/1', 'Phòng Tin học 1'),
        note: ''
      },
      thu3: {
        tiet1: slot('6-IC3-04', 'Lớp 6/4 + 6/7', 'Phòng Tin học 1'),
        tiet2: slot('7-IC3-04', 'Lớp 7/4 + 7/6', 'Phòng Tin học 1'),
        tiet3: slot('7-IC3-04', 'Lớp 7/4 + 7/6', 'Phòng Tin học 1'),
        note: ''
      },
      thu4: emptyDay(),
      thu5: {
        tiet1: slot('6-IC3-01', 'Lớp 6/1', 'Phòng Tin học 1'),
        tiet2: null,
        tiet3: slot('6-IC3-04', 'Lớp 6/4 + 6/7', 'Phòng Tin học 1'),
        note: ''
      },
      thu6: {
        tiet1: slot('6-IC3-03', 'Lớp 6/3 + 6/6', 'Phòng Tin học 3'),
        tiet2: slot('6-IC3-03', 'Lớp 6/3 + 6/6', 'Phòng Tin học 3'),
        tiet3: null,
        note: ''
      }
    }
  },
  {
    id: 'ic3_teacher_4',
    order: 4,
    teacherName: 'Âu Nhất Tâm',
    days: {
      thu2: emptyDay(),
      thu3: emptyDay(),
      thu4: {
        tiet1: slot('8-IC3-03', 'Lớp 8/3 + 8/4', 'Phòng Tin học 1'),
        tiet2: slot('8-IC3-03', 'Lớp 8/3 + 8/4', 'Phòng Tin học 1'),
        tiet3: slot('8-IC3-01', 'Lớp 8/1+8/6+8/7', 'Phòng Tin học 1'),
        note: ''
      },
      thu5: emptyDay(),
      thu6: {
        tiet1: slot('8-IC3-01', 'Lớp 8/1+8/6+8/7', 'Phòng Tin học 1'),
        tiet2: slot('7-IC3-03', 'Lớp 7/3', 'Phòng Tin học 1'),
        tiet3: slot('7-IC3-03', 'Lớp 7/3', 'Phòng Tin học 1'),
        note: ''
      }
    }
  }
];

export const sanitizeSlotData = (rawSlot) => {
  if (!rawSlot || typeof rawSlot !== 'object') return null;
  const ic3Class = sanitizeText(rawSlot.ic3Class || '', 60).trim();
  const regularClass = sanitizeText(rawSlot.regularClass || '', 80).trim();
  const room = sanitizeText(rawSlot.room || '', 80).trim();
  if (!ic3Class && !regularClass && !room) return null;
  return { ic3Class, regularClass, room };
};

export const normalizeTeacherDays = (rawDays = {}) => {
  const days = {};
  IC3_DAY_LIST.forEach(({ key }) => {
    const src = rawDays[key] || {};
    days[key] = {
      tiet1: sanitizeSlotData(src.tiet1),
      tiet2: sanitizeSlotData(src.tiet2),
      tiet3: sanitizeSlotData(src.tiet3),
      note: sanitizeText(src.note || '', 160).trim()
    };
  });
  return days;
};

export const listenToIc3AccessConfig = (callback) => {
  const docRef = doc(db, 'settings', 'ic3_schedule_access');
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        callback(snap.data());
      } else {
        callback({
          allowedUserIds: [],
          allowedNames: [],
          revokedUserIds: [],
          revokedNames: []
        });
      }
    },
    (error) => {
      console.error('Error listening to IC3 access config:', error);
    }
  );
};

export const updateIc3AccessConfig = async (payload) => {
  try {
    await setDoc(
      doc(db, 'settings', 'ic3_schedule_access'),
      {
        allowedUserIds: Array.isArray(payload.allowedUserIds) ? payload.allowedUserIds : [],
        allowedNames: Array.isArray(payload.allowedNames) ? payload.allowedNames : [],
        revokedUserIds: Array.isArray(payload.revokedUserIds) ? payload.revokedUserIds : [],
        revokedNames: Array.isArray(payload.revokedNames) ? payload.revokedNames : [],
        updatedAt: Date.now(),
        updatedBy: sanitizeText(payload.updatedBy || 'VIP Admin', 100)
      },
      { merge: true }
    );
    return { success: true };
  } catch (error) {
    console.error('Error updating IC3 access config:', error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const getIc3ScheduleMeta = async () => {
  try {
    const snap = await getDoc(doc(db, 'settings', 'ic3_schedule_meta'));
    if (snap.exists()) {
      return { ...DEFAULT_IC3_META, ...snap.data() };
    }
    return { ...DEFAULT_IC3_META };
  } catch (error) {
    console.error('Error getting IC3 schedule meta:', error);
    return { ...DEFAULT_IC3_META };
  }
};

export const updateIc3ScheduleMeta = async ({ title, effectiveDate, updatedBy = 'Admin' }) => {
  try {
    await setDoc(
      doc(db, 'settings', 'ic3_schedule_meta'),
      {
        title: sanitizeText(title || DEFAULT_IC3_META.title, 200).trim(),
        effectiveDate: sanitizeText(effectiveDate || '', 150).trim(),
        updatedBy: sanitizeText(updatedBy, 100),
        updatedAt: Date.now()
      },
      { merge: true }
    );
    return { success: true };
  } catch (error) {
    console.error('Error updating IC3 schedule meta:', error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const listenToIc3Schedules = (callback) => {
  const colRef = collection(db, COLLECTIONS.IC3_SCHEDULES);
  return onSnapshot(
    colRef,
    (snap) => {
      const list = [];
      snap.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      list.sort((a, b) => {
        const orderA = Number(a.order) || 999999;
        const orderB = Number(b.order) || 999999;
        if (orderA !== orderB) return orderA - orderB;
        return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      });
      callback(list);
    },
    (error) => {
      console.error('Error listening to IC3 schedules:', error);
    }
  );
};

export const seedDefaultIc3SchedulesIfNeeded = async (createdBy = 'System') => {
  try {
    const seedRef = doc(db, 'settings', 'ic3_schedule_seed');
    const [seedSnap, existingSnap] = await Promise.all([
      getDoc(seedRef),
      getDocs(collection(db, COLLECTIONS.IC3_SCHEDULES))
    ]);

    if (seedSnap.exists() && seedSnap.data()?.seeded) {
      return { seeded: false };
    }
    if (!existingSnap.empty) {
      await setDoc(seedRef, { seeded: true, seededAt: Date.now() }, { merge: true });
      return { seeded: false };
    }

    const batch = writeBatch(db);
    DEFAULT_IC3_TEACHERS.forEach((teacher) => {
      const ref = doc(db, COLLECTIONS.IC3_SCHEDULES, teacher.id);
      batch.set(ref, {
        order: teacher.order,
        teacherName: teacher.teacherName,
        days: teacher.days,
        createdBy: sanitizeText(createdBy, 100),
        createdAt: Date.now()
      });
    });
    batch.set(seedRef, { seeded: true, seededAt: Date.now() }, { merge: true });
    await batch.commit();
    return { seeded: true };
  } catch (error) {
    console.error('Error seeding default IC3 schedules:', error);
    return { seeded: false, error: error.message || error.toString() };
  }
};

export const addIc3TeacherSchedule = async (data) => {
  try {
    const teacherName = sanitizeText(data.teacherName || '', 120).trim();
    if (!teacherName) {
      return { success: false, error: 'Vui lòng nhập tên giáo viên.' };
    }
    const payload = {
      order: Number(data.order) || Date.now(),
      teacherName,
      days: normalizeTeacherDays(data.days || {}),
      createdBy: sanitizeText(data.createdBy || 'Admin', 100),
      createdAt: Date.now()
    };
    const docRef = await addDoc(collection(db, COLLECTIONS.IC3_SCHEDULES), payload);
    return { success: true, id: docRef.id, data: { id: docRef.id, ...payload } };
  } catch (error) {
    console.error('Error adding IC3 teacher schedule:', error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const updateIc3TeacherSchedule = async (id, data) => {
  try {
    const teacherName = sanitizeText(data.teacherName || '', 120).trim();
    if (!teacherName) {
      return { success: false, error: 'Vui lòng nhập tên giáo viên.' };
    }
    const payload = {
      order: Number(data.order) || 1,
      teacherName,
      days: normalizeTeacherDays(data.days || {}),
      updatedBy: sanitizeText(data.updatedBy || 'Admin', 100),
      updatedAt: Date.now()
    };
    await updateDoc(doc(db, COLLECTIONS.IC3_SCHEDULES, id), payload);
    return { success: true };
  } catch (error) {
    console.error('Error updating IC3 teacher schedule:', error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const deleteIc3TeacherSchedule = async (id) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.IC3_SCHEDULES, id));
    return { success: true };
  } catch (error) {
    console.error('Error deleting IC3 teacher schedule:', error);
    return { success: false, error: error.message || error.toString() };
  }
};
