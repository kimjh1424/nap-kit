export const reserveSql = `INSERT INTO rentals (kit,phone_hash,student_hash,token_hash,started_at,ends_at,amount,phone,student)
SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM rentals WHERE ends_at > ? AND (phone_hash = ? OR student_hash = ? OR token_hash = ?))
ON CONFLICT(kit) DO UPDATE SET phone=excluded.phone,student=excluded.student,phone_hash=excluded.phone_hash,student_hash=excluded.student_hash,token_hash=excluded.token_hash,started_at=excluded.started_at,ends_at=excluded.ends_at,amount=excluded.amount
WHERE rentals.ends_at <= excluded.started_at`;
export function validate(input) {
  const phone = String(input.phone ?? '').replace(/[\s-]/g, '');
  const student = String(input.student ?? '').trim();
  const kit = Number(input.kit), hours = Number(input.hours);
  if (!/^01[016789]\d{7,8}$/.test(phone)) throw new Error('올바른 휴대전화 번호를 입력해주세요.');
  if (!/^\d{5,12}$/.test(student)) throw new Error('학번은 숫자 5~12자리로 입력해주세요.');
  if (!Number.isInteger(kit) || kit < 1 || kit > 5) throw new Error('키트를 선택해주세요.');
  if (!Number.isInteger(hours) || hours < 1 || hours > 6) throw new Error('이용 시간은 1~6시간 중 선택해주세요.');
  if (input.consent !== true) throw new Error('예약 정보 처리에 동의해주세요.');
  return {phone, student, kit, hours};
}
