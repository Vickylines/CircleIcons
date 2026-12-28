// Project choices belong to the selected source, independent of its position in the queue.
const ProjectPack = (() => {
  const saved = new WeakMap();

  function suggest(item, index, used) {
    let base = item.key;
    if (base === 'custom') {
      const stem = item.label.normalize('NFKC').replace(/\.[^.]+$/, '').toLowerCase()
        .replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
      base = stem ? (/^\d/.test(stem) ? 'icon_' : '') + stem : 'icon_'+String(index+1).padStart(2,'0');
    }
    base = base.slice(0,32);
    let name = base;
    for (let n=2;used.has(name);n++) {
      const suffix = '_'+n;
      name = base.slice(0,32-suffix.length)+suffix;
    }
    return name;
  }

  function rows(items) {
    const used = new Set(items.map(item=>saved.get(item)?.name));
    return items.map((item,index)=>{
      let row = saved.get(item);
      if (!row) {
        const name=suggest(item,index,used);
        row = {item,name,initial:name};
        saved.set(item,row);
        used.add(name);
      }
      return row;
    });
  }

  function restore(item,name,initial) {
    saved.set(item,{item,name,initial});
  }

  function renamed(item) {
    const row=saved.get(item);
    return row && row.name!==row.initial;
  }

  function resetName(item) {
    const row=saved.get(item);
    if (row) row.name=row.initial;
  }

  function error(row, all) {
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(row.name)) return '用小写英文字母开头，可加数字和下划线，最多 32 位。';
    const other=all.find(r=>r!==row && r.name===row.name);
    return other ? '与第 '+(all.indexOf(other)+1)+' 张重名，请换个名称。' : '';
  }

  function tile(row,size) {
    const proof=Proof.density(row.item,size);
    const manual=size===24 && row.item.manual;
    const picked=!manual && row.item.repairs.has(size);
    const result=Proof.active(row.item,size);
    const kind=manual?'逐格编辑':picked?'已修正':'原始缩图';
    return {proof,manual,picked,result,kind};
  }

  function resources(name) {
    return {launcher:'ic_ci_'+name+'_launcher', notification:'ic_ci_'+name+'_notification'};
  }

  function tally(row) {
    let changed=0, available=0, issues=0;
    for (const {size} of Proof.steps) {
      const {proof,result,picked,manual}=tile(row,size);
      if (picked || manual) changed++;
      if (proof.delta && !picked && !manual) available++;
      if (!result.intact) issues++;
    }
    return {changed,available,issues};
  }

  function applyAll(all) {
    for (const row of all) for (const {size} of Proof.steps) {
      const {proof,manual}=tile(row,size);
      if (proof.delta && !manual) row.item.repairs.add(size);
    }
  }

  const encoder=new TextEncoder();
  function guide(all) {
    const intro = [
      'CircleIcons  Android 图标资源',
      '',
      '浏览器打开 index.html 查看各密度的导出图片。report.csv 记录每张图的笔画、孔洞和细线检查结果。',
      '将 res 合入 app/src/main/res，保留各目录层级。',
      '桌面图标使用 AndroidManifest.xml 中 application 的 android:icon 属性。',
      '通知使用 setSmallIcon，显示颜色由系统决定。',
      '',
      'Open index.html to inspect every density. Merge res into app/src/main/res.',
      'Choose a launcher for the application element and a small icon for each notification.',
      '',
    ];
    for (const {name} of all) {
      const {launcher,notification}=resources(name);
      intro.push(name, 'android:icon="@mipmap/'+launcher+'"', 'setSmallIcon(R.drawable.'+notification+')', '');
    }
    return intro.join('\n');
  }

  async function build(all,progress) {
    for (const row of all) {
      const issue=error(row,all);
      if (issue) throw new Error(issue);
    }
    const files=[];
    const report=[['资源名','桌面图标','通知图标','密度','边长(px)','导出方式','原稿笔画','原稿孔洞',
      '初始笔画','初始孔洞','导出笔画','导出孔洞','初始轮廓差异','导出轮廓差异',
      '初始细线缺口(格)','导出细线缺口(格)','蒙版','前景大小(%)']];
    for (const [index,row] of all.entries()) {
      if (!await progress(index,all.length)) return null;
      const {item,name}=row;
      const {launcher,notification}=resources(name);
      for (const {label,size} of Proof.steps) {
        const {proof:g,result:r,kind}=tile(row,size);
        report.push([name,launcher,notification,label,size,kind,g.parts,g.holes,g.before.parts,g.before.holes,
          r.parts,r.holes,g.before.mismatches,r.mismatches,g.before.thin,r.thin,
          item.current.mask==='round'?'圆形':'系统',item.current.scale]);
      }
      files.push(...Resources.entries(Proof.render(item),name));
    }
    files.push(['report.csv',Resources.csv(report)],['README.txt',encoder.encode(guide(all))],
      ['index.html',encoder.encode(projectSheet(all,resources))]);
    return Resources.archive(files);
  }

  return {rows, restore, error, renamed, resetName, tile, resources, tally, applyAll, build};
})();
