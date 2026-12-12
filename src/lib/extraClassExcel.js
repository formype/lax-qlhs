import * as XLSX from 'xlsx';
import {
  extractGradeNumber,
  parseLinkedClassParts,
  isStudentDroppedOut
} from './firebase';

/**
 * Normalize Vietnamese text (NFC, single spaces, lowercase) for reliable comparison.
 */
export const normalizeVNText = (value) =>
  String(value || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Strip Vietnamese diacritics and normalize spaces/case for fuzzy matching (e.g. "Luu" -> "luu").
 */
export const stripVNAccents = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Normalize regular class name (e.g. "6/4", "6.4", "6 / 4" -> "6/4").
 */
export const normalizeClassToken = (value) =>
  String(value || '')
    .normalize('NFC')
    .replace(/\s+/g, '')
    .replace(/[.\-_]/g, '/')
    .toLowerCase();

const normalizeTargetClassLookupKey = (value, { stripLeadingZeros = false } = {}) => {
  let clean = normalizeVNText(value)
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ');
  if (stripLeadingZeros) {
    clean = clean.replace(/(^|-)0+(\d+)/g, '$1$2');
  }
  return clean;
};

/**
 * Read non-empty bounding box of a worksheet so formatted blank rows (up to 1,048,576) don't stall parsing.
 */
const getCompactSheetRows = (ws) => {
  if (!ws) return [];
  let maxR = -1;
  let maxC = -1;
  for (const key of Object.keys(ws)) {
    if (key.startsWith('!')) continue;
    const cell = ws[key];
    if (cell && cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== '') {
      const pos = XLSX.utils.decode_cell(key);
      if (pos.r > maxR) maxR = pos.r;
      if (pos.c > maxC) maxC = pos.c;
    }
  }
  if (maxR < 0 || maxC < 0) return [];
  return XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    range: { s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } }
  });
};

/**
 * Detect header row and column indices dynamically across standard and custom sheets.
 */
const detectHeaderAndColumns = (rows) => {
  const maxScan = Math.min(rows.length, 15);
  for (let r = 0; r < maxScan; r++) {
    const row = rows[r] || [];
    let mahsCol = -1;
    let hotenCol = -1;
    let tenlopCol = -1;

    row.forEach((cell, idx) => {
      const h = normalizeVNText(cell);
      if (!h) return;

      if (
        mahsCol === -1 &&
        (h === 'mã hs' ||
          h === 'mã học sinh' ||
          h === 'mahs' ||
          h === 'ma hs' ||
          h === 'mã số' ||
          h.includes('mã học sinh') ||
          h.includes('mã hs'))
      ) {
        mahsCol = idx;
        return;
      }

      if (
        hotenCol === -1 &&
        (h.includes('họ & tên') ||
          h.includes('họ và tên') ||
          h.includes('họ tên') ||
          h === 'hoten' ||
          h.includes('tên học sinh') ||
          h.includes('tên hs'))
      ) {
        hotenCol = idx;
        return;
      }

      if (
        tenlopCol === -1 &&
        (h === 'lớp' || h === 'tenlop' || h === 'lớp chính khóa' || h === 'lớp học')
      ) {
        tenlopCol = idx;
      }
    });

    if (hotenCol !== -1) {
      return {
        headerIdx: r,
        mahsCol,
        hotenCol,
        tenlopCol,
        hasMahsColumn: mahsCol !== -1
      };
    }
  }

  // Fallback for legacy 3-column template [Mã HS, Họ tên, Lớp] without recognized header text
  const firstRow = rows[0] || [];
  const firstCell = normalizeVNText(firstRow[0]);
  const looksLikeHeader = firstCell.includes('mã') || firstCell.includes('stt');
  return {
    headerIdx: looksLikeHeader ? 0 : -1,
    mahsCol: 0,
    hotenCol: 1,
    tenlopCol: 2,
    hasMahsColumn: true
  };
};

/**
 * Find matching target class object from a sheet name or top title row (e.g. "LỚP: 6 - STEM - 03").
 */
const findMatchingTargetClass = (sheetName, rows, extraClasses, classField) => {
  const exactMap = new Map();
  const tolerantMap = new Map();

  extraClasses.forEach((cls) => {
    const title = cls[classField] || cls.name || '';
    const exactKey = normalizeTargetClassLookupKey(title, { stripLeadingZeros: false });
    const tolKey = normalizeTargetClassLookupKey(title, { stripLeadingZeros: true });
    if (exactKey && !exactMap.has(exactKey)) exactMap.set(exactKey, cls);
    if (tolKey && !tolerantMap.has(tolKey)) tolerantMap.set(tolKey, cls);
  });

  const tryMatch = (candidate) => {
    if (!candidate) return null;
    const exactKey = normalizeTargetClassLookupKey(candidate, { stripLeadingZeros: false });
    if (exactMap.has(exactKey)) return exactMap.get(exactKey);
    const tolKey = normalizeTargetClassLookupKey(candidate, { stripLeadingZeros: true });
    return tolerantMap.get(tolKey) || null;
  };

  const fromSheetName = tryMatch(sheetName);
  if (fromSheetName) return fromSheetName;

  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    for (const cell of rows[i] || []) {
      const text = String(cell || '').trim();
      const m = text.match(/lớp\s*:\s*(.+)$/i);
      if (m) {
        const fromBanner = tryMatch(m[1]);
        if (fromBanner) return fromBanner;
      }
    }
  }
  return null;
};

/**
 * Build O(1) lookup indices across all students for fast name + class resolution.
 */
export const buildStudentLookupIndex = (allStudents = []) => {
  const activeStudents = allStudents.filter((s) => !isStudentDroppedOut(s));
  const byMahs = new Map();
  const byExactNameClass = new Map();
  const byStrippedNameClass = new Map();
  const byExactName = new Map();
  const byStrippedName = new Map();
  const byClass = new Map();

  const pushToMap = (map, key, val) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(val);
  };

  allStudents.forEach((s) => {
    const cleanMahs = String(s.mahs || '').trim().toUpperCase();
    if (cleanMahs) byMahs.set(cleanMahs, s);
  });

  activeStudents.forEach((s) => {
    const exactName = normalizeVNText(s.hoten);
    const strippedName = stripVNAccents(s.hoten);
    const clsToken = normalizeClassToken(s.tenlop || s.lop);

    pushToMap(byExactName, exactName, s);
    pushToMap(byStrippedName, strippedName, s);
    pushToMap(byClass, clsToken, s);

    if (exactName && clsToken) {
      pushToMap(byExactNameClass, `${exactName}||${clsToken}`, s);
    }
    if (strippedName && clsToken) {
      pushToMap(byStrippedNameClass, `${strippedName}||${clsToken}`, s);
    }
  });

  return {
    allStudents,
    activeStudents,
    byMahs,
    byExactNameClass,
    byStrippedNameClass,
    byExactName,
    byStrippedName,
    byClass
  };
};

const toCandidateSummary = (s) => ({
  id: s.id || null,
  mahs: String(s.mahs || '').trim().toUpperCase(),
  hoten: s.hoten || '',
  tenlop: s.tenlop || s.lop || '',
  khoi: s.khoi || ''
});

const scoreNameSimilarity = (targetName, candidateName) => {
  const tWords = stripVNAccents(targetName).split(' ').filter(Boolean);
  const cWords = stripVNAccents(candidateName).split(' ').filter(Boolean);
  if (tWords.length === 0 || cWords.length === 0) return 0;

  let score = 0;
  const cSet = new Set(cWords);
  tWords.forEach((w) => {
    if (cSet.has(w)) score += 2;
  });
  // Strong boost if given name (last word) matches
  if (tWords[tWords.length - 1] === cWords[cWords.length - 1]) {
    score += 4;
  }
  // Boost if surname (first word) matches
  if (tWords[0] === cWords[0]) {
    score += 1;
  }
  return score;
};

/**
 * Resolve student Mã HS from (hoten, tenlop) when Excel file omits Mã HS.
 */
const resolveStudentFromNameAndClass = ({
  rawHoten,
  rawTenlop,
  targetGrade,
  studentIndex
}) => {
  const exactName = normalizeVNText(rawHoten);
  const strippedName = stripVNAccents(rawHoten);
  const clsToken = normalizeClassToken(rawTenlop);

  // 1. Exact NFC lowercase name + exact class
  if (exactName && clsToken) {
    const exactMatches = studentIndex.byExactNameClass.get(`${exactName}||${clsToken}`) || [];
    if (exactMatches.length === 1) {
      return {
        resolutionStatus: 'auto_exact',
        student: exactMatches[0],
        candidates: []
      };
    }
    if (exactMatches.length > 1) {
      return {
        resolutionStatus: 'ambiguous',
        student: null,
        candidates: exactMatches.map(toCandidateSummary)
      };
    }
  }

  // 2. Diacritic-insensitive name + exact class (e.g. "Luu Thiên Long" -> "Lưu Thiên Long")
  if (strippedName && clsToken) {
    const fuzzyMatches = studentIndex.byStrippedNameClass.get(`${strippedName}||${clsToken}`) || [];
    if (fuzzyMatches.length === 1) {
      return {
        resolutionStatus: 'auto_fuzzy',
        student: fuzzyMatches[0],
        candidates: []
      };
    }
    if (fuzzyMatches.length > 1) {
      return {
        resolutionStatus: 'ambiguous',
        student: null,
        candidates: fuzzyMatches.map(toCandidateSummary)
      };
    }
  }

  // 3. Name match across target grade (or school) if class missing or didn't match exact class
  const filterByTargetGrade = (list) => {
    if (!targetGrade) return list;
    return list.filter(
      (s) => extractGradeNumber(s.khoi || s.tenlop || s.lop) === targetGrade
    );
  };

  const nameMatchesInGrade = [
    ...filterByTargetGrade(studentIndex.byExactName.get(exactName) || []),
    ...filterByTargetGrade(studentIndex.byStrippedName.get(strippedName) || [])
  ];
  const uniqueNameMatches = Array.from(
    new Map(nameMatchesInGrade.map((s) => [String(s.mahs || '').toUpperCase(), s])).values()
  );

  // If Excel didn't specify class and there's a unique match in the grade, auto-resolve
  if (!clsToken && uniqueNameMatches.length === 1) {
    return {
      resolutionStatus: 'auto_fuzzy',
      student: uniqueNameMatches[0],
      candidates: []
    };
  }

  if (uniqueNameMatches.length > 0) {
    return {
      resolutionStatus: 'ambiguous',
      student: null,
      candidates: uniqueNameMatches.map(toCandidateSummary)
    };
  }

  // 4. Ranked fallback candidates from the student's Excel regular class (or grade) for manual pick
  let pool = clsToken ? studentIndex.byClass.get(clsToken) || [] : [];
  if (pool.length === 0 && targetGrade) {
    pool = filterByTargetGrade(studentIndex.activeStudents);
  }
  const rankedCandidates = [...pool]
    .sort((a, b) => {
      const diff = scoreNameSimilarity(rawHoten, b.hoten) - scoreNameSimilarity(rawHoten, a.hoten);
      if (diff !== 0) return diff;
      return String(a.hoten || '').localeCompare(String(b.hoten || ''), 'vi');
    })
    .slice(0, 60)
    .map(toCandidateSummary);

  return {
    resolutionStatus: 'unresolved',
    student: null,
    candidates: rankedCandidates
  };
};

const isSummaryOrFooterRow = (rawStt, rawHoten, rawTenlop) => {
  if (rawTenlop) return false;
  if (String(rawStt || '').trim() && !Number.isNaN(Number(rawStt))) return false;
  const normName = normalizeVNText(rawHoten);
  return (
    normName === 'tổng' ||
    normName === 'tổng cộng' ||
    normName.startsWith('tổng số') ||
    normName === 'cộng' ||
    normName.startsWith('ghi chú') ||
    normName.startsWith('người lập')
  );
};

/**
 * Parse an uploaded Excel workbook (both standard template and multi-sheet custom files).
 */
export const parseWorkbookForEnrollment = ({
  arrayBuffer,
  selectedClass,
  extraClasses,
  allStudents,
  classField
}) => {
  const data = new Uint8Array(arrayBuffer);
  const workbook = XLSX.read(data, { type: 'array' });
  const studentIndex = buildStudentLookupIndex(allStudents);

  const selectedClassName = selectedClass ? selectedClass[classField] || selectedClass.name || '' : '';
  const sheetEntries = workbook.SheetNames.map((sheetName) => {
    const ws = workbook.Sheets[sheetName];
    const rows = getCompactSheetRows(ws);
    if (rows.length === 0) return null;
    const headerInfo = detectHeaderAndColumns(rows);
    const matchedClass = findMatchingTargetClass(sheetName, rows, extraClasses, classField);
    return { sheetName, rows, headerInfo, matchedClass };
  }).filter(Boolean);

  if (sheetEntries.length === 0) {
    return {
      isMultiSheet: false,
      sheetGroups: [],
      rows: [],
      error: 'File Excel không có dữ liệu hợp lệ.'
    };
  }

  // Multi-sheet mode if more than 1 non-empty sheet OR a single sheet whose name maps directly to a known class
  const isMultiSheet =
    sheetEntries.length > 1 ||
    (sheetEntries.length === 1 &&
      !!sheetEntries[0].matchedClass &&
      !sheetEntries[0].headerInfo.hasMahsColumn);

  const sheetGroups = [];
  const parsedRows = [];
  let uidCounter = 1;

  sheetEntries.forEach(({ sheetName, rows, headerInfo, matchedClass }) => {
    const targetCls = isMultiSheet ? matchedClass : selectedClass;
    const targetClassId = targetCls?.id || '';
    const targetClassName = targetCls ? targetCls[classField] || targetCls.name || '' : '';
    const targetGrade = extractGradeNumber(
      parseLinkedClassParts(targetClassName || sheetName).grade
    );

    const { headerIdx, mahsCol, hotenCol, tenlopCol, hasMahsColumn } = headerInfo;
    let rowCountInSheet = 0;

    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      if (!row || row.length === 0) continue;

      const rawMahs = hasMahsColumn && mahsCol >= 0 ? String(row[mahsCol] || '').trim().toUpperCase() : '';
      const rawHoten = hotenCol >= 0 ? String(row[hotenCol] || '').trim() : '';
      const rawTenlop = tenlopCol >= 0 ? String(row[tenlopCol] || '').trim() : '';

      if (!rawMahs && !rawHoten) continue;
      if (!hasMahsColumn && isSummaryOrFooterRow(row[0], rawHoten, rawTenlop)) continue;

      rowCountInSheet++;

      let mahs = rawMahs;
      let hoten = rawHoten;
      let tenlop = rawTenlop;
      let khoi = '';
      let studentId = null;
      let resolutionStatus = 'standard';
      let candidates = [];

      if (rawMahs) {
        const matched = studentIndex.byMahs.get(rawMahs);
        if (matched) {
          khoi = matched.khoi || '';
          tenlop = rawTenlop || matched.tenlop || '';
          hoten = rawHoten || matched.hoten || '';
          studentId = matched.id || null;
        }
      } else {
        const resolved = resolveStudentFromNameAndClass({
          rawHoten,
          rawTenlop,
          targetGrade,
          studentIndex
        });
        resolutionStatus = resolved.resolutionStatus;
        candidates = resolved.candidates;
        if (resolved.student) {
          mahs = String(resolved.student.mahs || '').trim().toUpperCase();
          hoten = resolved.student.hoten || rawHoten;
          tenlop = resolved.student.tenlop || rawTenlop;
          khoi = resolved.student.khoi || '';
          studentId = resolved.student.id || null;
        }
      }

      parsedRows.push({
        uid: `row-${uidCounter++}`,
        sheetName,
        excelRowNumber: r + 1,
        targetClassId,
        targetClassName: targetClassName || (isMultiSheet ? sheetName : selectedClassName),
        excelHoten: rawHoten,
        excelTenlop: rawTenlop,
        mahs,
        hoten,
        tenlop,
        khoi,
        studentId,
        hasMahsColumn,
        resolutionStatus, // 'standard' | 'auto_exact' | 'auto_fuzzy' | 'ambiguous' | 'unresolved' | 'manual'
        candidates,
        isIgnored: false
      });
    }

    sheetGroups.push({
      sheetName,
      targetClassId,
      targetClassName,
      matchedSystemClass: !!matchedClass,
      rowCount: rowCountInSheet
    });
  });

  if (parsedRows.length === 0) {
    return {
      isMultiSheet,
      sheetGroups,
      rows: [],
      error: 'Không tìm thấy dòng dữ liệu học sinh nào trong file Excel.'
    };
  }

  return {
    isMultiSheet,
    sheetGroups,
    rows: parsedRows,
    error: ''
  };
};

/**
 * Evaluate all preview rows (including cross-sheet linked-class rules within the uploaded workbook).
 */
export const evaluateEnrollmentPreviewRows = ({
  rows,
  extraClassesById,
  allStudentsByMahs,
  cfg,
  getStudentEnrollmentStatus
}) => {
  const seenPerTargetClass = new Set();
  const workbookLinkedByMahs = new Map();

  return rows.map((item) => {
    if (item.isIgnored) {
      return {
        ...item,
        statusType: 'ignored',
        statusNote: 'Đã bỏ qua',
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: false,
        blockedByRule: false,
        blockType: '',
        blockTooltip: ''
      };
    }

    const targetCls = item.targetClassId ? extraClassesById.get(item.targetClassId) || null : null;
    if (!targetCls) {
      return {
        ...item,
        statusType: 'no_target_class',
        statusNote: `Chưa khớp lớp "${item.sheetName}"`,
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: false,
        blockedByRule: true,
        blockType: 'no_target_class',
        blockTooltip: `Không tìm thấy lớp "${item.sheetName}" trên hệ thống — hãy chọn lớp tương ứng ở phần ánh xạ sheet`
      };
    }

    const targetClassName = targetCls[cfg.classField] || targetCls.name || item.targetClassName;

    if (!item.excelHoten && !item.hoten) {
      return {
        ...item,
        targetClassName,
        statusType: 'invalid',
        statusNote: 'Thiếu Họ tên',
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: false,
        blockedByRule: false,
        blockType: '',
        blockTooltip: ''
      };
    }

    if (!item.mahs) {
      const note =
        item.resolutionStatus === 'ambiguous'
          ? `Trùng tên (${item.candidates?.length || 0} HS)`
          : 'Không tìm thấy Mã HS';
      return {
        ...item,
        targetClassName,
        statusType: 'needs_manual',
        statusNote: note,
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: false,
        blockedByRule: false,
        blockType: '',
        blockTooltip: 'Vui lòng chọn học sinh tương ứng từ danh sách hoặc tìm trong toàn trường'
      };
    }

    const cleanMahs = item.mahs.trim().toUpperCase();
    const matchedStudent = allStudentsByMahs.get(cleanMahs) || null;
    if (matchedStudent && isStudentDroppedOut(matchedStudent)) {
      return {
        ...item,
        targetClassName,
        statusType: 'blocked',
        statusNote: 'HS đã nghỉ bỏ học',
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: false,
        blockedByRule: true,
        blockType: 'dropped_out',
        blockTooltip: 'Học sinh đã nghỉ bỏ học'
      };
    }

    // Duplicate in same target class within the Excel preview
    const dupKey = `${targetCls.id}::${cleanMahs}`;
    if (seenPerTargetClass.has(dupKey)) {
      return {
        ...item,
        targetClassName,
        statusType: 'duplicate_in_file',
        statusNote: 'Trùng trong sheet',
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: false,
        blockedByRule: true,
        blockType: 'duplicate_in_file',
        blockTooltip: `Mã ${cleanMahs} xuất hiện nhiều lần trong lớp "${targetClassName}"`
      };
    }
    seenPerTargetClass.add(dupKey);

    const gradeHint =
      item.khoi || matchedStudent?.khoi || matchedStudent?.tenlop || item.tenlop || '';
    const dbStatus = getStudentEnrollmentStatus(cleanMahs, gradeHint, targetCls);

    if (dbStatus.inCurrent) {
      return {
        ...item,
        targetClassName,
        statusType: 'in_current',
        statusNote: 'Đã có trong lớp',
        isValid: true,
        isEnrolled: true,
        inCurrent: true,
        inOther: dbStatus.inOther,
        blockedByRule: false,
        blockType: '',
        otherClassName: dbStatus.otherClassName,
        blockTooltip: ''
      };
    }

    if (dbStatus.blockedByRule) {
      return {
        ...item,
        targetClassName,
        statusType: 'blocked',
        statusNote: dbStatus.blockLabel,
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: dbStatus.inOther,
        blockedByRule: true,
        blockType: dbStatus.blockType,
        otherClassName: dbStatus.otherClassName,
        blockTooltip: dbStatus.blockTooltip
      };
    }

    // Also enforce intra-workbook cross-sheet rules across earlier valid rows
    const priorWorkbookEntries = workbookLinkedByMahs.get(cleanMahs) || [];
    if (cfg.enforceSingleClass && priorWorkbookEntries.length > 0) {
      const priorName = priorWorkbookEntries[0].targetClassName;
      return {
        ...item,
        targetClassName,
        statusType: 'blocked',
        statusNote: `Trùng file: ${priorName}`,
        isValid: false,
        isEnrolled: true,
        inCurrent: false,
        inOther: true,
        blockedByRule: true,
        blockType: 'workbook_conflict',
        otherClassName: priorName,
        blockTooltip: `Trong file Excel đã xếp ${cleanMahs} vào lớp "${priorName}"`
      };
    }

    if (cfg.enforceLinkedRules && priorWorkbookEntries.length > 0) {
      const targetParts = parseLinkedClassParts(targetClassName);
      const wbConflict = priorWorkbookEntries.find((prior) => {
        const priorParts = parseLinkedClassParts(prior.targetClassName);
        if (targetParts.grade && priorParts.grade && targetParts.grade !== priorParts.grade) {
          return true;
        }
        return (
          targetParts.classGroupName &&
          priorParts.classGroupName &&
          targetParts.classGroupName.toLowerCase() === priorParts.classGroupName.toLowerCase()
        );
      });

      if (wbConflict) {
        return {
          ...item,
          targetClassName,
          statusType: 'blocked',
          statusNote: `Trùng trong file: ${wbConflict.targetClassName}`,
          isValid: false,
          isEnrolled: true,
          inCurrent: false,
          inOther: true,
          blockedByRule: true,
          blockType: 'workbook_conflict',
          otherClassName: wbConflict.targetClassName,
          blockTooltip: `Trong cùng file Excel đã có lớp cùng tên hoặc khác khối "${wbConflict.targetClassName}"`
        };
      }
    }

    if (!workbookLinkedByMahs.has(cleanMahs)) {
      workbookLinkedByMahs.set(cleanMahs, []);
    }
    workbookLinkedByMahs.get(cleanMahs).push({
      targetClassId: targetCls.id,
      targetClassName
    });

    return {
      ...item,
      targetClassName,
      statusType: 'ready',
      statusNote: dbStatus.inOther
        ? `Sẵn sàng (đã học: ${dbStatus.otherClassName})`
        : 'Sẵn sàng thêm',
      isValid: true,
      isEnrolled: false,
      inCurrent: false,
      inOther: dbStatus.inOther,
      blockedByRule: false,
      blockType: '',
      otherClassName: dbStatus.otherClassName,
      blockTooltip: ''
    };
  });
};
