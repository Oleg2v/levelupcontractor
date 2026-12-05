/** NOAA fractional-year approximation; the slider spans the local civil date in Los Angeles. */
const RAD = Math.PI / 180;
const localDate = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Los_Angeles', year:'numeric', month:'2-digit', day:'2-digit' });

export function daylightSun(date: Date, latitude: number, longitude: number, fraction: number) {
  const parts = localDate.formatToParts(date);
  const part = (type:string) => Number(parts.find(p => p.type === type)?.value);
  const year = part('year'), midnight = Date.UTC(year, part('month')-1, part('day'));
  const day = (midnight - Date.UTC(year,0,1))/86400000;
  const g = 2*Math.PI*day / ((Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/86400000);
  const equation = 229.18*(.000075 + .001868*Math.cos(g) - .032077*Math.sin(g) - .014615*Math.cos(2*g) - .040849*Math.sin(2*g));
  const decl = .006918 - .399912*Math.cos(g) + .070257*Math.sin(g) - .006758*Math.cos(2*g)
    + .000907*Math.sin(2*g) - .002697*Math.cos(3*g) + .00148*Math.sin(3*g);
  const lat = latitude*RAD;
  const halfDay = Math.acos(Math.max(-1, Math.min(1,
    (Math.cos(90.833*RAD)-Math.sin(lat)*Math.sin(decl)) / (Math.cos(lat)*Math.cos(decl)))));
  const hourAngle = (2*Math.max(0,Math.min(1,fraction))-1)*halfDay;
  const minutesUTC = 720 - 4*longitude - equation + 4*hourAngle/RAD;
  return { instant:new Date(midnight+minutesUTC*60000),
    east:-Math.cos(decl)*Math.sin(hourAngle),
    north:Math.cos(lat)*Math.sin(decl)-Math.sin(lat)*Math.cos(decl)*Math.cos(hourAngle),
    up:Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(hourAngle) };
}
