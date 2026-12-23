// Presence of the preference advertises support even when both bits are clear.
export function validFormat(value) {
  return Number.isInteger(value) && value >= 0 && value <= 3;
}

export function feedbackKind(s) {
  const hardware = String(s?.hardwareId || s?.hwType || s?.hardware || '').toLowerCase();
  if (s?.feedbackMode === 'none' || hardware === 'esp32-01') return null;
  if (hardware.startsWith('esp32-s3')) return s?.feedbackMode === 'audio' ? 'audio' : null;
  if (hardware === 'esp32-c3' || hardware === 'esp32-c3-01') return 'motor';
  return ['motor','audio'].includes(s?.feedbackMode) ? s.feedbackMode : null;
}

const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: '2-digit',
  day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
});
export function formatStamp(date, fmt, dial = false) {
  const {year,month,day,hour,minute,second} = Object.fromEntries(
    parts.formatToParts(date).map(({type,value}) => [type,value]));
  const clock = fmt & 1 ? (Number(hour)%12 || 12) + ':' + minute + (hour < 12 ? ' AM' : ' PM')
    : hour + ':' + minute + (dial ? ':' + second : '');
  if (dial) return clock;
  return (fmt & 2 ? month+'/'+day+'/'+year : day+'.'+month+'.'+year) + ' ' + clock;
}
