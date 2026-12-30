function formatLocalDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayStr() {
  return formatLocalDate(new Date());
}

export function monthAgo() {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const day = today.getDate();
  const targetYear = month === 0 ? year - 1 : year;
  const targetMonth = month === 0 ? 11 : month - 1;
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return formatLocalDate(new Date(targetYear, targetMonth, Math.min(day, lastDay)));
}
