/* Analytics modules share safe DOM builders, reports and grouped collapsible navigation. */
(function(root){
  'use strict';
  const $=id=>document.getElementById(id);
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==null&&text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
  function action(text,fn,cls){const b=node('button',text,'btn '+(cls||'ghost'));b.type='button';b.onclick=fn;return b;}
  function block(target,title,txt){const a=node('section',null,'area-block');a.append(node('h3',title));/* الشرح التقني مش على الشاشة: بيتسجل في data-note للمراجعة وبس. */if(txt)a.dataset.note=txt;target.append(a);return a;}
  function warn(target,text){target.append(node('p','غير متاح: '+text,'note warn'));}
  /* سطور المصدر والمسارات التقنية مش بتتعرض للمستخدم؛ بتتسجل في data-provenance. */
  const PROV=/^(المصدر:|fields:|الحقول:|جاءت من|الجدول:)/;
  function stripProvenance(el){
    for(const p of [...el.querySelectorAll('p.hint,p.note')]){
      if(PROV.test((p.textContent||'').trim())){p.dataset.provenance=p.textContent;p.textContent='';p.style.display='none';}
    }
  }
  function open(tab){const b=document.querySelector('nav [data-t="'+tab+'"],nav [data-extra="'+tab+'"],#moreAnalyticsNav [data-t="'+tab+'"],#moreAnalyticsNav [data-extra="'+tab+'"]');if(b)b.click();}
  function period(meta){const a=root.HSBI_REPORT;return meta&&a.iso(meta.period_from)&&a.iso(meta.period_to)?'من '+a.date(meta.period_from)+' إلى '+a.date(meta.period_to):'فترة النسخة غير مسجلة.';}
  function model(D,title,headers,rows,opts){
    const m=D.meta||{}, def={from:m.period_from,to:m.period_to};
    return root.HSBI_REPORT.report(title,m,Object.assign(def,opts,{columns:headers.map(d=>({label:d[0],type:d[1]||'text',width:d[2]||1/headers.length})),rows}));
  }
  function table(target,m,opts){
    if(!m.rows.length){warn(target,m.notes[0]||'مفيش صفوف مطابقة في النسخة.');return;}
    const host=node('div');target.append(host);root.HSBI_REPORT_UI.mount(m,host,Object.assign({header:false},opts));
  }

  // Grouped collapsible department navigation (closed by default so nothing is cluttered open)
  const GROUPS = [
    {
      key: 'sales', title: 'قسم المبيعات',
      links: [
        { tab: 'customers', label: 'العملاء وكشف حساب عميل' },
        { tab: 'invoices', label: 'فواتير البيع والمرتجعات' },
        { tab: 'profit', label: 'الربحية' },
        { tab: 'ageing', label: 'أعمار الديون' },
      ],
      ids: ['collections','activity','rfm-pro','forecast-pro','periods-pro','receipts-pro','compare']
    },
    {
      key: 'purchases', title: 'قسم الخزنة والبنوك والمصروفات',
      links: [],
      ids: ['suppliers','purchases','expenses','treasury','employees','solf','advances','accounting-suppliers','accounting-purchases','accounting-expenses','accounting-treasury','accounting-employees','accounting-banks','accounting-checks','accounting-solf','opening-balances']
    },
    {
      key: 'inventory', title: 'قسم المخزون',
      links: [],
      ids: ['price-lists','abc-rop-pro','prices','halek','stores','branches','accounting-stores','accounting-branches','accounting-units','accounting-categories','accounting-halek']
    },
    {
      key: 'audit', title: 'المراجعة والقرار',
      links: [],
      ids: ['decision','decision-engine','smart-hub','review','line-audit-pro','alerts','anomalies-pro','deep','coverage','assistant','whatif']
    },
    {
      key: 'admin', title: 'النسخ والإدارة',
      links: [],
      ids: ['backup-policy','source-updates','excel','workboard','team','messages','settings-pro']
    }
  ];

  function classifyGroup(id, title) {
    const lid = String(id || '').toLowerCase();
    const lt = String(title || '');
    for (const g of GROUPS) {
      if (g.ids.includes(lid)) return g.key;
    }
    if (/مشتري|مورد|خزن|شيك|مصروف|بنك|موظف|سلف|مندوب|suppl|purchas|expens|treasur|bank|employ|solf|check|kazn/.test(lid + ' ' + lt)) return 'purchases';
    if (/مخز|صنف|أصناف|اصناف|هالك|فرع|وحد|تصنيف|سعر|invent|item|store|branch|unit|categ|halek|price|abc|rop/.test(lid + ' ' + lt)) return 'inventory';
    if (/مبيع|عميل|عملاء|تحصيل|عمر|أعمار|اعمار|rfm|توقع|ربح|فترة|نشاط|sale|cust|coll|age|forecast|period|receipt/.test(lid + ' ' + lt)) return 'sales';
    if (/نسخ|تحديث|استيراد|فريق|رسائل|اعداد|إعداد|شغل|backup|sync|excel|team|msg|setting|work/.test(lid + ' ' + lt)) return 'admin';
    return 'audit';
  }

  function ensureGroupsContainer() {
    const nav = $('moreAnalyticsNav');
    if (!nav) return null;
    if (nav.dataset.grouped === '1') return nav;
    nav.dataset.grouped = '1';
    nav.innerHTML = '';
    nav.className = 'dept-accordion';

    for (const g of GROUPS) {
      const d = document.createElement('details');
      d.className = 'dept-group';
      d.dataset.group = g.key;
      // Closed by default so the screen stays neat and uncluttered
      const sum = document.createElement('summary');
      sum.textContent = g.title;
      const body = document.createElement('div');
      body.className = 'dept-body';
      d.append(sum, body);

      // Quick links to built-in primary tabs inside the matching department
      for (const lnk of g.links) {
        const qb = node('button', lnk.label, 'dept-link');
        qb.type = 'button';
        qb.dataset.t = lnk.tab;
        qb.onclick = () => {
          const realTab = document.querySelector('.classic-tabs [data-t="' + lnk.tab + '"], #classicMore .srow[data-t="' + lnk.tab + '"]');
          if (realTab) realTab.click();
          const more = $('classicMore');
          if (more && !more.hidden) {
            more.hidden = true;
            const tg = $('navToggle');
            if (tg) tg.setAttribute('aria-expanded', 'false');
          }
        };
        body.append(qb);
      }

      // Keep only one department open at a time for calm, tidy browsing
      d.addEventListener('toggle', () => {
        if (d.open) {
          nav.querySelectorAll('details.dept-group').forEach(other => {
            if (other !== d && other.open) other.open = false;
          });
        }
      });

      nav.append(d);
    }
    return nav;
  }

  /* أقسام ليها تبويب مستقل في الشريط السفلي (زي المشتريات) بتتسجل هنا،
     وبترسم جوه حاوية القسم نفسها بدل «مراكز التحليل». */
  const TAB_SECTIONS = {};
  function add(id,title,description,render,opts){
    if(opts&&opts.tab){
      (TAB_SECTIONS[opts.tab]=TAB_SECTIONS[opts.tab]||[]).push({id,title,description,render});
      return;
    }
    const nav = ensureGroupsContainer();
    if(!nav) return;
    const gKey = classifyGroup(id, title);
    const body = nav.querySelector('details.dept-group[data-group="' + gKey + '"] .dept-body') || nav;
    const b=node('button',title,'dept-link');b.type='button';b.dataset.extra=id;
    b.onclick=()=>{
      const target=$('extraArea'), D=root.HSBI_GET_DATA();
      if(!root.HSBI_HAS_DATA){open('upload');return;}
      if(root.canOpenSection&&!root.canOpenSection(id)){
        root.HSBI_OWNER_AREA('extra');
        $('pageTitle').textContent=title;
        target.replaceChildren();
        const w=node('section',null,'area-block');w.append(node('h3','حساب مندوب'),node('p','الشاشة دي للمالك والمدير بس.','hint'));
        target.append(w);return;
      }
      root.HSBI_OWNER_AREA('extra');
      $('pageTitle').textContent=title;
      for(const x of nav.querySelectorAll('button'))x.classList.toggle('on',x===b);
      const more = $('classicMore');
      if (more && !more.hidden) {
        more.hidden = true;
        const tg = $('navToggle');
        if (tg) tg.setAttribute('aria-expanded', 'false');
      }
      const h=node('header',null,'area-head');const inner=node('div');inner.append(node('h2',title),node('p',description,'hint'));h.append(inner);target.replaceChildren(h);
      render(target,D,root.HSBI_AREAS);
      stripProvenance(target);
    };
    body.append(b);
  }

  /* يرسم كل بلوكات التبويب في حاويته. بيرجع false لو التبويب مفيهوش محتوى مسجل. */
  function mount(tab,targetId){
    const list=TAB_SECTIONS[tab]||[];
    const target=$(targetId);
    if(!list.length||!target) return false;
    /* مفيش بيانات: سيب القسم يعرض حالته الفاضية بدل ما يحوّل لشاشة الرفع */
    if(!root.HSBI_HAS_DATA){target.replaceChildren();return false;}
    if(root.canOpenSection&&!root.canOpenSection(tab)){
      target.replaceChildren();
      const w=node('section',null,'area-block');
      w.append(node('h3','حساب مندوب'),node('p','الشاشة دي للمالك والمدير بس.','hint'));
      target.append(w);return false;
    }
    const D=root.HSBI_GET_DATA();
    target.replaceChildren();
    for(const m of list){
      const sec=node('section',null,'tab-section');
      if(m.description) sec.append(node('p',m.description,'hint'));
      target.append(sec);
      m.render(sec,D,root.HSBI_AREAS);
    }
    stripProvenance(target);
    if(root.HSBI_FIT) setTimeout(root.HSBI_FIT.run,60);
    return true;
  }
  function hasTab(tab){return !!(TAB_SECTIONS[tab]&&TAB_SECTIONS[tab].length);}
  root.HSBI_AREAS={add,node,block,warn,open,period,model,table,action,mount,hasTab};
})(window);
