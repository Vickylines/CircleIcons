// Original wayfinding studies for a fictional ferry terminal. Strokes use
// a 48-unit grid. A second revision changes four signs in the same family.
const palette=['#066a6b','#334f98','#b54824','#804769','#28704d','#6254a0'];
const signs=[
 ['ferry','渡轮',0,'M12 21V13H36V21 M19 13V8H29V13 M24 18V32 M14 34L9 24L24 19L39 24L34 34 M9 38Q14 34 19 38Q24 42 29 38Q34 34 39 38'],
 ['bridge','大桥',1,'M7 31H41 M15 37V12 M33 37V12 M8 24Q14 20 15 12Q24 36 33 12Q34 20 40 24 M20 23V31 M28 23V31'],
 ['lighthouse','灯塔',2,'M12 39H36 M16 38L19 21H29L32 38 M14 21H34 M18 20V14H30V20 M16 14L24 8L32 14 M18 32L29 26 M8 15L11 17 M37 17L40 15'],
 ['anchor','锚地',3,'M24 18V38 M17 22H31 M9 26Q11 37 24 39Q37 37 39 26 M8 31L9 26L14 29 M34 29L39 26L40 31 M24 8A5 5 0 1 1 24 18A5 5 0 1 1 24 8Z'],
 ['sail','帆船',4,'M23 8V28H10L23 8Z M29 15L37 28H29Z M8 34H40L34 39H14Z'],
 ['waves','潮汐',5,'M8 17Q12 11 17 15Q24 21 30 15Q35 11 40 15 M8 26Q12 20 17 24Q24 30 30 24Q35 20 40 24 M8 35Q12 29 17 33Q24 39 30 33Q35 29 40 33'],
 ['wind','风向',0,'M9 39H24 M16 39V10 M16 16L23 11L39 15V24L23 27L16 21 M23 11V27 M31 14V25'],
 ['beacon','航标',1,'M25 37V16 M18 37H32 M16 10C10 15 10 23 16 28 M33 10C39 15 39 23 33 28 M20 15Q17 19 20 23 M29 15Q32 19 29 23'],
 ['bus','公交',4,'M12 34Q9 34 9 31V15Q9 10 14 10H34Q39 10 39 15V31Q39 34 36 34Z M9 24H39 M24 11V24 M14 35V39 M34 35V39 M15 29H18 M30 29H33'],
 ['train','列车',5,'M18 32H30Q36 32 36 26V14Q36 8 30 8H18Q12 8 12 14V26Q12 32 18 32Z M12 21H36 M18 26H19 M29 26H30 M18 32L12 40 M30 32L36 40 M15 37H33'],
 ['bike','单车',0,'M14 25A7 7 0 1 1 14 39A7 7 0 1 1 14 25Z M34 25A7 7 0 1 1 34 39A7 7 0 1 1 34 25Z M14 32L20 18L28 18L34 32 M18 12H23 M26 10H32 M26 10L28 18'],
 ['walk','步行',2,'M27 8A3 3 0 1 1 27 14A3 3 0 1 1 27 8 M12 25L17 19L24 18L30 24H37 M24 18L20 27L28 31L31 40 M20 27L16 35L10 39'],
 ['parking','停车',1,'M13 39V10H26Q36 10 36 19Q36 28 26 28H13 M20 21H26Q29 21 29 19Q29 17 26 17H20Z'],
 ['taxi','出租车',3,'M10 23L15 15H33L38 23 M8 24H40V34H8Z M13 34V38 M35 34V38 M20 10H28 M13 29H16 M32 29H35'],
 ['tram','电车',4,'M20 8L28 14 M28 8L20 14 M14 16H34Q37 16 37 19V32Q37 35 34 35H14Q11 35 11 32V19Q11 16 14 16Z M11 26H37 M24 16V26 M17 35L13 40 M31 35L35 40 M23 30H25'],
 ['route','换乘',5,'M8 15H36L30 9 M40 33H12L18 39 M36 15L30 21 M12 33L18 27'],
 ['boat_ticket','船票',2,'M9 13H39V20C33 20 33 28 39 28V35H9V28C15 28 15 20 9 20Z M28 14V17 M28 22V26 M28 31V34 M18 20H22 M18 26H22'],
 ['clock','时刻表',0,'M24 8A16 16 0 1 1 24 40A16 16 0 1 1 24 8Z M24 15V25L31 29'],
 ['lockers','寄存',3,'M10 14H38V37H10Z M18 14V9H30V14 M17 20V31 M31 20V31 M15 37V40 M33 37V40'],
 ['map','导览',1,'M8 13L19 9L29 13L40 9V35L29 39L19 35L8 39Z M19 9V35 M29 13V39'],
 ['camera','观景',5,'M9 15H16L19 10H29L32 15H39V37H9Z M24 19A7 7 0 1 1 24 33A7 7 0 1 1 24 19Z'],
 ['umbrella','雨具',4,'M8 24A16 14 0 0 1 40 24Z M24 9V7 M24 24V35A4 4 0 0 0 32 35 M16 24Q16 16 24 10Q32 16 32 24'],
 ['coffee','茶歇',2,'M9 18H32V26Q32 34 24 34H17Q9 34 9 26Z M32 19H35A5 5 0 0 1 35 29H31 M9 39H34 M15 8V12 M22 8V12 M29 8V12'],
 ['flag','集合',0,'M13 40V9 M14 11C22 4 27 18 37 11V28C27 35 22 21 14 28']
];

const changed={
  ferry:'M12 22V13H36V22 M19 13V8H29V13 M24 19V30 M14 33L9 24L24 18L39 24L34 33 M9 38Q14 34 19 38Q24 42 29 38Q34 34 39 38',
  bike:'M14 25A7 7 0 1 1 14 39A7 7 0 1 1 14 25Z M34 25A7 7 0 1 1 34 39A7 7 0 1 1 34 25Z M14 32L20 18H28L34 32 M15 12H22 M26 10H33 M26 10L28 18 M18 14L23 26L28 18',
  boat_ticket:'M8 12H40V19C33 19 33 29 40 29V36H8V29C15 29 15 19 8 19Z M29 13V17 M29 22V26 M29 31V35 M17 20H23 M17 27H21',
  clock:'M24 8A16 16 0 1 1 24 40A16 16 0 1 1 24 8Z M24 14V24L30 30 M8 24H11 M37 24H40 M24 37V40'
};

export const revisions=Object.keys(changed).sort();
export function artwork(revised=false) {
  return signs.map(([name,title,colour,base])=>{
    const path=revised&&changed[name] || base;
    const art='<rect width="48" height="48" fill="'+palette[colour]+'"/>'+
      '<path d="'+path+'" fill="none" stroke="#ffffff" stroke-width="2.85" stroke-linecap="round" stroke-linejoin="round"/>';
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="432" height="432" viewBox="0 0 48 48">'+art+'</svg>';
    return {name,title,svg,art};
  });
}

export function board() {
  const items=artwork(true).map(({name,title,art},i)=>{
    const x=108+154*(i%8), y=132+161*Math.floor(i/8);
    return `  <g transform="translate(${x} ${y})">
    <title>${title}</title>
    <g transform="translate(-48 0) scale(2)" clip-path="url(#frame)">${art}</g>
    <text y="126">${title}</text>
    <text class="key" y="144">${name}</text>
  </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1294 640" width="1294" height="640" role="img" aria-labelledby="heading">
  <title id="heading">江岸通行，轮渡站的二十四枚图标</title>
  <rect width="1294" height="640" rx="28" fill="#f4f5ef"/>
  <defs><clipPath id="frame"><rect width="48" height="48" rx="14"/></clipPath></defs>
  <style>text{font:600 18px system-ui,sans-serif;fill:#143834;text-anchor:middle}.key{font:14px ui-monospace,monospace;fill:#566966}</style>
  <text x="60" y="67" style="text-anchor:start;font-size:33px">江岸通行</text>
  <text x="1234" y="65" style="text-anchor:end;letter-spacing:2px;font-size:15px">CIRCLEICONS   /   HARBOUR   24</text>
  <path stroke="#bfcfc7" d="M60 95H1234"/>
${items.join('\n')}
</svg>\n`;
}
