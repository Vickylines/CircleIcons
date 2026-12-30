// Existing five Android resource directories are permanent anchors.
// An optional file adds one icon at one density, not the whole family.
export const anchors=[160,240,320,480,640];
export const labels=['mdpi','hdpi','xhdpi','xxhdpi','xxxhdpi'];
export const grid=Array.from({length:25},(_,i)=>160+20*i);
export const intervals=anchors.slice(1).map((end,i)=>grid.filter(d=>d>=anchors[i]&&d<=end));
export const side=d=>Math.round(24*d/160);
export const file=(name,dpi)=>'res/drawable-'+(labels[anchors.indexOf(dpi)]||dpi+'dpi')+'/ic_ci_'+name+'_notification.png';

export function markerPairs() {
  const pairs=[];
  for(const values of intervals) {
    for(const lo of values)for(const hi of values)if(lo<hi)pairs.push([lo,hi]);
  }
  return pairs;
}
