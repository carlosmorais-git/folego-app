import { html, render, Component } from './vendor/htm-preact.js';

const MES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const KEY = 'folego:v1';
const KINDS = { fixed: 'Conta fixa', sub: 'Assinatura', debt: 'Dívida', extra: 'Despesa do mês', income: 'Renda extra' };
const HINT = { fixed: 'Todo mês: aluguel, luz, internet', sub: 'Renova sozinha: streaming, academia', debt: 'Parcelas com fim: cartão, empréstimo', extra: 'Só em um mês: IPVA, presente' };
const now = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); };
const mName = (m) => MES[m % 12] + ' de ' + Math.floor(m / 12);
const mShort = (m) => MES[m % 12].slice(0, 3) + '/' + String(Math.floor(m / 12)).slice(2);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (n) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = (n) => (n < 0 ? '−R$ ' : 'R$ ') + num(Math.abs(n));
const brl0 = (n) => { const r = Math.round(n); return (r < 0 ? '−R$ ' : 'R$ ') + Math.abs(r).toLocaleString('pt-BR'); };
const parse = (t) => {
  let s = String(t || '').replace(/[^\d.,]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
};
const seed = () => {
  const b = now();
  const i = (id, kind, name, value, more) => Object.assign({ id: 'ex' + id, ex: true, kind, name, value, on: true }, more);
  return { income: 3200, exIncome: true, limit: 80, items: [
    i(1, 'fixed', 'Aluguel', 950), i(2, 'fixed', 'Mercado', 600), i(3, 'fixed', 'Energia', 160), i(4, 'fixed', 'Internet', 100), i(5, 'fixed', 'Celular', 50),
    i(6, 'sub', 'Academia', 90), i(7, 'sub', 'Streaming de vídeo', 45), i(8, 'sub', 'Música', 22), i(9, 'sub', 'Armazenamento', 10),
    i(10, 'debt', 'Cartão parcelado', 380, { start: b - 1, end: b + 2 }), i(11, 'debt', 'Notebook', 260, { start: b - 4, end: b + 5 }), i(12, 'debt', 'Curso', 180, { start: b + 4, end: b + 9 }),
    i(13, 'extra', 'Presentes', 250, { month: b }), i(14, 'extra', 'IPVA', 420, { month: b + 1 }),
    i(15, 'income', 'Bico', 400, { start: b + 2, end: b + 4 }), i(16, 'income', 'Férias', 1060, { start: b + 6, end: b + 6 }), i(17, 'income', '13º salário', 1600, { start: b + 11, end: b + 11 })
  ] };
};
const load = () => {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.items)) return d; } catch (e) {}
  return null;
};
const when = (t) => {
  if (!t) return 'sem data';
  const d = new Date(t), z = (n) => String(n).padStart(2, '0');
  return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' às ' + z(d.getHours()) + ':' + z(d.getMinutes());
};
const isMonth = (m) => Number.isInteger(m) && m >= 24000 && m < 25212;
// Lê um arquivo exportado e só deixa passar o que o app entende.
const readBackup = (text) => {
  let raw;
  try { raw = JSON.parse(text); } catch (e) { return null; }
  const d = raw && raw.app === 'folego' ? raw.data : null;
  if (!d || !Array.isArray(d.items)) return null;
  const ids = {}, items = [];
  d.items.forEach((x, i) => {
    if (!x || !Object.prototype.hasOwnProperty.call(KINDS, x.kind) || typeof x.name !== 'string' || !x.name.trim()) return;
    if (typeof x.value !== 'number' || !isFinite(x.value) || x.value <= 0) return;
    const span = x.kind === 'debt' || x.kind === 'income';
    if (span && !(isMonth(x.start) && isMonth(x.end) && x.start <= x.end)) return;
    if (x.kind === 'extra' && !isMonth(x.month)) return;
    let id = String(x.id || '');
    if (!id || ids['k' + id]) id = 'imp' + Date.now() + '-' + i;
    ids['k' + id] = true;
    const it = { id, kind: x.kind, name: x.name.trim().slice(0, 80), value: x.value, on: x.on !== false };
    if (x.ex === true) it.ex = true;
    if (span) { it.start = x.start; it.end = x.end; }
    if (x.kind === 'extra') it.month = x.month;
    items.push(it);
  });
  const income = typeof d.income === 'number' && isFinite(d.income) && d.income > 0 ? d.income : 0;
  const limit = typeof d.limit === 'number' && d.limit >= 50 && d.limit <= 90 ? d.limit : 80;
  const updatedAt = typeof d.updatedAt === 'number' && isFinite(d.updatedAt) ? d.updatedAt : 0;
  return { data: { income, exIncome: d.exIncome === true, limit, items, updatedAt }, skipped: d.items.length - items.length };
};

class App extends Component {
  constructor(props) {
    super(props);
    const data = load() || seed();
    this.state = { data, incomeText: data.income ? num(data.income) : '', sel: 0, allSpans: false, form: null, error: '', pending: null, notice: '' };
    this.fileRef = (el) => { this.fileEl = el; };
    this.nameRef = (el) => { this.nameEl = el; this.focusName(); };
    this.onStorage = (e) => {
      if (e.key !== KEY) return;
      const d = load();
      if (d) this.setState({ data: d, incomeText: d.income ? num(d.income) : '' });
    };
  }
  componentDidMount() { window.addEventListener('storage', this.onStorage); }
  componentWillUnmount() { window.removeEventListener('storage', this.onStorage); }
  componentDidUpdate() { this.focusName(); }
  focusName() { if (this.wantFocus && this.nameEl && this.nameEl.isConnected) { this.wantFocus = false; this.nameEl.focus(); } }

  put(patch, extra) {
    const data = Object.assign({}, this.state.data, { updatedAt: Date.now() }, patch);
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
    this.setState(Object.assign({ data }, extra));
  }
  async exportData() {
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    const name = 'folego-' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.json';
    const text = JSON.stringify({ app: 'folego', version: 1, exportedAt: d.toISOString(), data: this.state.data }, null, 2);
    // No celular, abre o compartilhamento do sistema quando ele aceita o arquivo.
    try {
      const file = new File([text], name, { type: 'application/json' });
      if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return this.setState({ notice: 'Dados exportados.' });
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    this.setState({ notice: 'Arquivo ' + name + ' enviado para os downloads.' });
  }
  async pickFile(e) {
    const input = e.target, file = input.files && input.files[0];
    if (!file) return;
    let got = null;
    try { if (file.size < 2000000) got = readBackup(await file.text()); } catch (err) {}
    input.value = '';
    if (!got) return this.setState({ notice: 'Esse arquivo não é um backup do Fôlego. Nada foi alterado.' });
    this.setState({ pending: got, notice: '' });
  }
  applyImport() {
    const d = this.state.pending.data;
    this.put(d, { pending: null, sel: 0, incomeText: d.income ? num(d.income) : '', notice: 'Dados importados. Última edição: ' + when(d.updatedAt) + '.' });
  }
  openForm(kind, it) {
    const cur = now() + this.state.sel;
    const s = it ? (it.kind === 'extra' ? it.month : it.start) : cur;
    const start = s === undefined ? cur : s;
    const end = it && it.end !== undefined ? it.end : kind === 'income' ? start : start + 5;
    this.wantFocus = true;
    this.setState({ error: '', form: { id: it ? it.id : null, kind, name: it ? it.name : '', value: it ? num(it.value) : '',
      sm: String(start % 12), sy: String(Math.floor(start / 12)), em: String(end % 12), ey: String(Math.floor(end / 12)) } });
  }
  field(k) { return (e) => this.setState({ error: '', form: Object.assign({}, this.state.form, { [k]: e.target.value }) }); }
  setStart(k) {
    return (e) => {
      const f = Object.assign({}, this.state.form), single = f.kind === 'income' && f.sm === f.em && f.sy === f.ey;
      f[k] = e.target.value;
      if (single) { f.em = f.sm; f.ey = f.sy; }
      this.setState({ error: '', form: f });
    };
  }
  save(e) {
    if (e && e.preventDefault) e.preventDefault();
    const f = this.state.form, value = parse(f.value), name = f.name.trim();
    const start = Number(f.sy) * 12 + Number(f.sm), end = Number(f.ey) * 12 + Number(f.em);
    const badYear = (y) => !(Number(y) >= 2000 && Number(y) <= 2100);
    const span = f.kind === 'debt' || f.kind === 'income';
    let error = '';
    if (!name) error = 'Dê um nome para reconhecer depois.';
    else if (value <= 0) error = 'Informe um valor maior que zero.';
    else if ((span || f.kind === 'extra') && badYear(f.sy) || span && badYear(f.ey)) error = 'Confira o ano, com quatro números.';
    else if (span && end < start) error = f.kind === 'debt' ? 'A última parcela não pode vir antes da primeira.' : 'O último mês não pode vir antes do primeiro.';
    if (error) return this.setState({ error });
    const items = this.state.data.items, old = items.find((x) => x.id === f.id);
    const it = { id: f.id || 'i' + Date.now(), kind: f.kind, name, value, on: old ? old.on : true };
    if (span) { it.start = start; it.end = end; }
    if (f.kind === 'extra') it.month = start;
    this.put({ items: old ? items.map((x) => (x.id === f.id ? it : x)) : items.concat(it) }, { form: null, error: '' });
  }

  renderVals() {
    const { data, form, incomeText, error, pending, notice } = this.state;
    const { income, limit, items } = data, base = now(), sel = this.state.sel;
    const sum = (a) => a.reduce((t, x) => t + x.value, 0);
    const of = (k) => items.filter((x) => x.kind === k);
    const F = sum(of('fixed')), S = sum(of('sub').filter((x) => x.on));
    const rows = Array.from({ length: 12 }, (_, i) => {
      const m = base + i;
      const d = sum(of('debt').filter((x) => x.start <= m && x.end >= m)), x = sum(of('extra').filter((e) => e.month === m));
      const bonus = sum(of('income').filter((e) => e.start <= m && e.end >= m)), inc = income + bonus;
      const total = F + S + d + x, pct = income > 0 ? total / income * 100 : 0;
      const st = income <= 0 ? 'none' : pct > limit ? 'hold' : pct > limit - 10 ? 'warn' : 'ok';
      return { m, d, x, bonus, inc, total, pct, st, left: inc - total };
    });
    const max = Math.max(...rows.map((r) => Math.max(r.inc, r.total)), 1), hasIncome = income > 0;
    const h = (v) => (v / max * 100) + '%';
    const PILL = { hold: ['Segurar', '#A33B0B', '#FFFFFF'], warn: ['Atenção', '#FBE0C6', '#6B2A08'], ok: ['Livre', '#D9E6F8', '#17407E'], none: ['Sem renda', '#E3EAF2', '#33475E'] };
    const p = (n) => Math.round(n) + '%';

    let headline, subline, tone = 'setup';
    const holds = rows.map((r, i) => (r.st === 'hold' ? i : -1)).filter((i) => i >= 0);
    if (!hasIncome) { headline = 'Quanto entra por mês?'; subline = 'Preencha a renda base e veja quais meses pedem cuidado.'; }
    else if (!items.some((x) => x.kind !== 'income')) { headline = 'Agora, para onde o dinheiro vai?'; subline = 'Adicione contas fixas, assinaturas e dívidas para ver os próximos 12 meses.'; }
    else if (!holds.length) {
      tone = 'calm';
      const top = rows.reduce((a, r) => (r.total > a.total ? r : a));
      headline = 'Nenhum mês para segurar nos próximos 12.';
      subline = 'O mais cheio é ' + mName(top.m) + ', com ' + p(top.pct) + ' da renda base comprometida.';
    } else {
      const a = holds[0]; let z = a;
      tone = a === 0 ? 'now' : 'soon';
      while (z < 11 && rows[z + 1].st === 'hold') z++;
      const rest = holds.filter((i) => i > z).length;
      if (a === 0 && z === 11) { headline = 'Segure os gastos nos próximos 12 meses.'; subline = 'Todos passam do seu limite de ' + limit + '% da renda base. Veja abaixo o que dá para cortar.'; }
      else {
        headline = a === z ? (a === 0 ? 'Segure os gastos neste mês.' : cap(mName(rows[a].m)) + ' é mês de segurar.')
          : a === 0 ? 'Segure os gastos até ' + mName(rows[z].m) + '.' : 'Segure os gastos de ' + mName(rows[a].m) + ' a ' + mName(rows[z].m) + '.';
        if (z < 11) {
          const ends = of('debt').filter((x) => x.end === rows[z].m).map((x) => x.name);
          const why = ends.length ? ', com o fim de ' + ends.join(' e ') : '';
          subline = 'Em ' + mName(rows[z + 1].m) + ' o comprometido cai para ' + p(rows[z + 1].pct) + ' da renda base' + why + '.';
        } else subline = 'Esse período passa do seu limite de ' + limit + '% da renda base.';
        if (rest) subline += ' Depois disso, ' + (rest === 1 ? 'mais 1 mês aperta.' : 'mais ' + rest + ' meses apertam.');
      }
    }

    const r = rows[sel], w = (v) => (v / Math.max(r.inc, r.total, 1) * 100) + '%';
    const list = (arr) => arr.map((x) => ({ name: x.name, on: x.on, valueText: brl(x.value), opacity: x.on ? '1' : '0.62',
      editLabel: 'Editar ' + x.name + ', ' + brl(x.value), toggleLabel: 'Contar ' + x.name + ' no cálculo', edit: () => this.openForm(x.kind, x),
      toggle: () => this.put({ items: items.map((y) => (y.id === x.id ? Object.assign({}, y, { on: !y.on }) : y)) }) }));
    const extras = of('extra').filter((x) => x.month === r.m), off = of('sub').filter((x) => !x.on);
    const debts = of('debt').slice().sort((a, b) => a.end - b.end);
    const nLeft = (x) => Math.max(0, x.end - Math.max(x.start, base) + 1);
    const owed = debts.reduce((t, x) => t + nLeft(x) * x.value, 0), lastEnd = Math.max(...debts.map((x) => x.end));
    const top = (frac) => 10 + 200 * (1 - frac);
    const iT = top(income / max), lT = top(income * limit / 100 / max);
    const span = (x) => {
      const a = Math.max(x.start, base) - base, z = Math.min(x.end, base + 11) - base, visible = a <= z;
      return { visible, hidden: !visible, col: (a + 1) + ' / ' + (z + 2), cur: x.start <= r.m && x.end >= r.m,
        range:x.start === x.end ? mShort(x.end) : x.start <= base ? 'até ' + mShort(x.end) : mShort(x.start) + ' a ' + mShort(x.end) };
    };
    const bonuses = of('income').filter((x) => x.end >= base).sort((a, b) => a.start - b.start).map((x) => Object.assign(span(x), {
      name: x.name, info: '+ ' + brl0(x.value) + (x.end > x.start ? ' por mês' : ''), until: x.end > x.start ? 'até ' + mShort(x.end) : mShort(x.end),
      outside: 'Começa em ' + mName(x.start), edit: () => this.openForm('income', x), editLabel: 'Editar renda extra ' + x.name, chipBg: '#BFE5DB', chipFg: '#0E4A3D' }));
    const debtRows = debts.map((x) => {
      const k = nLeft(x);
      return Object.assign(span(x), { name: x.name, info: k ? brl0(x.value) + ' × ' + k : 'Quitada', until: 'até ' + mShort(x.end),
        outside: x.end < base ? 'Terminou em ' + mName(x.end) : 'Começa em ' + mName(x.start), edit: () => this.openForm('debt', x), editLabel: 'Editar dívida ' + x.name, chipBg: '#F6CDB4', chipFg: '#6B2A08' });
    });
    const all = this.state.allSpans, spans = bonuses.concat(debtRows), others = spans.filter((d) => !d.cur).length;
    const shown = (a) => (all ? a : a.filter((d) => d.cur));
    const TONE = { setup: ['#10233A', '#FFFFFF', '#CBD9EA'], calm: ['#D9E6F8', '#10233A', '#17407E'], soon: ['#FBE0C6', '#6B2A08', '#6B2A08'], now: ['#A33B0B', '#FFFFFF', '#FFE3D3'] };
    const f = form || { name: '', value: '', sm: '0', sy: '', em: '0', ey: '' };
    const n = Number(f.ey) * 12 + Number(f.em) - Number(f.sy) * 12 - Number(f.sm) + 1, v = parse(f.value);

    const inc = pending && pending.data, mine = data.updatedAt || 0, count = (k) => k + (k === 1 ? ' lançamento' : ' lançamentos');
    return {
      exportData: () => this.exportData(), pickImport: () => { if (this.fileEl) this.fileEl.click(); }, pickFile: (e) => this.pickFile(e), fileRef: this.fileRef,
      notice, hasNotice: !!notice, closeNotice: () => this.setState({ notice: '' }),
      importing: !!pending, applyImport: () => this.applyImport(), cancelImport: () => this.setState({ pending: null }),
      importKey: (e) => { if (e.key === 'Escape') this.setState({ pending: null }); },
      fileInfo: inc ? when(inc.updatedAt) + ', ' + count(inc.items.length) : '', hereInfo: when(mine) + ', ' + count(items.length),
      importWarn: !inc ? '' : (inc.updatedAt < mine ? 'O arquivo é mais antigo do que os dados daqui. ' : '') + (pending.skipped ? count(pending.skipped) + (pending.skipped === 1 ? ' com erro ficará de fora.' : ' com erro ficarão de fora.') : ''),
      hasImportWarn: !!inc && (inc.updatedAt < mine || pending.skipped > 0),
      headline, subline, incomeText, limit, hasIncome, heroBg: TONE[tone][0], heroFg: TONE[tone][1], heroSub: TONE[tone][2],
      incomeNote: r.bonus ? 'Com renda extra, ' + mName(r.m) + ' fica em ' + brl(r.inc) + '.' : 'Mude o valor e todos os meses são recalculados.',
      addIncome: () => this.openForm('income'),
      bonuses: shown(bonuses), debts: shown(debtRows), spans: shown(spans),
      noneHere: !all && spans.length > 0 && others === spans.length, noneText: 'Nenhuma dívida ou renda extra em ' + mName(r.m) + '.',
      hasOthers: others > 0, othersLabel: all ? 'Mostrar só as de ' + MES[r.m % 12] : 'Mostrar todas (' + spans.length + ')',
      toggleOthers: () => this.setState({ allSpans: !all }),
      hasExample: !!data.exIncome || items.some((x) => x.ex),
      clearExample: () => this.put({ items: items.filter((x) => !x.ex), income: data.exIncome ? 0 : income, exIncome: false }, { incomeText: data.exIncome ? '' : incomeText, sel: 0 }),
      setIncome: (e) => this.put({ income: parse(e.target.value), exIncome: false }, { incomeText: e.target.value }),
      fmtIncome: () => this.setState({ incomeText: income ? num(income) : '' }),
      setLimit: (e) => this.put({ limit: Number(e.target.value) }),
      incomeTop: (iT - 8) + 'px', limitTop: (lT - 8) + 'px', incomeLine: iT + 'px', limitLine: (lT - 1) + 'px',
      limitLeft: 'calc(' + w(income * limit / 100) + ' - 1px)', limitRow: 'calc(' + h(income * limit / 100) + ' - 1px)',
      months: rows.map((q, i) => ({ short: mShort(q.m), left: brl0(q.left), leftText: (q.left < 0 ? 'Falta ' : 'Sobra ') + brl0(Math.abs(q.left)), hf: h(F), hs: h(S), hd: h(q.d), hx: h(q.x), hb: h(income), hi: h(q.inc),
        pill: PILL[q.st][0], pillBg: PILL[q.st][1], pillFg: PILL[q.st][2], selected: i === sel, bg: i === sel ? '#DFE9F6' : 'transparent',
        aria: cap(mName(q.m)) + ': ' + PILL[q.st][0] + ', sobra ' + brl(q.left), pick: () => this.setState({ sel: i }) })),
      debtSummary: !debts.length ? 'Nenhuma dívida cadastrada. Informe a parcela e quando ela termina.' : owed ? 'Faltam ' + brl(owed) + ' em parcelas. A última termina em ' + mName(lastEnd) + '.' : 'Todas as dívidas estão quitadas.',
      selName: cap(mName(r.m)), selLabel: r.left < 0 ? 'Falta' : 'Sobra', selLeft: brl(Math.abs(r.left)),
      sel: { wf: w(F), ws: w(S), wd: w(r.d), wx: w(r.x), wb: w(income), wi: w(r.inc) },
      selText: income <= 0 ? 'Preencha a renda base para ver quanto está comprometido.' : p(r.pct) + ' da renda base comprometida. ' + (r.left < 0 ? 'As contas passam do que entra.' : r.st === 'hold' && r.bonus ? (r.total > income ? 'A renda extra cobre a diferença neste mês.' : 'Passou do limite de ' + limit + '%, mas a renda extra dá folga neste mês.') : r.st === 'hold' ? 'Passou do seu limite de ' + limit + '%.' : 'Ainda cabem ' + brl(income * limit / 100 - r.total) + ' até o seu limite.'),
      breakdown: [['Renda' + (r.bonus ? ' base' : ''), income, 'transparent']].concat(r.bonus ? [['Renda extra', r.bonus, '#A9DACD']] : [], [['Contas fixas', F, '#17365C'], ['Assinaturas', S, '#4C86E0'], ['Dívidas', r.d, '#DB6A2E'], ['Despesas do mês', r.x, '#9DB4CC'], ['Total de gastos', r.total, 'transparent']])
        .map((b) => ({ label: b[0], value: brl(b[1]), color: b[2], weight: b[0] === 'Total de gastos' ? '700' : '400' })),
      prev: () => this.setState({ sel: Math.max(0, sel - 1) }), next: () => this.setState({ sel: Math.min(11, sel + 1) }), noPrev: sel === 0, noNext: sel === 11,
      fixed: list(of('fixed')), subs: list(of('sub')), extras: list(extras),
      noFixed: !of('fixed').length, noSubs: !of('sub').length, noExtras: !extras.length,
      fixedTotal: brl(F) + ' por mês', subsTotal: brl(S) + ' por mês' + (off.length ? ', ' + brl(sum(off)) + ' a menos' : ''), extrasTotal: brl(r.x) + ' em ' + mName(r.m),
      addAny: () => this.openForm('fixed'), addFixed: () => this.openForm('fixed'), addSub: () => this.openForm('sub'), addDebt: () => this.openForm('debt'), addExtra: () => this.openForm('extra'),
      open: !!form, form: f, isNew: !!form && !f.id && f.kind !== 'income', isEdit: !!form && !!f.id, isDebt: f.kind === 'debt', isExtra: f.kind === 'extra', isIncome: f.kind === 'income', isNewIncome: !!form && !f.id && f.kind === 'income',
      names: ['Bico', '13º salário', 'Férias'].map((t) => ({ label: t, on: f.name === t, border: f.name === t ? '#1F5EDB' : '#B9C7D6', bg: f.name === t ? '#E4EDFB' : '#FFFFFF', pick: () => this.setState({ error: '', form: Object.assign({}, f, { name: t }) }) })),
      incomePreview: n > 0 && n < 1200 ? (n === 1 ? 'Entra só neste mês' : 'Entra por ' + n + ' meses' + (v ? ', ' + brl(n * v) + ' no total' : '')) + '.' : 'O último mês não pode vir antes do primeiro.', error, hasError: !!error,
      formTitle: f.id ? 'Editar ' + KINDS[f.kind].toLowerCase() : f.kind === 'income' ? 'Adicionar renda extra' : 'Adicionar gasto',
      kinds: Object.keys(KINDS).filter((k) => k !== 'income').map((k) => ({ label: KINDS[k], hint: HINT[k], on: f.kind === k, border: f.kind === k ? '#1F5EDB' : '#B9C7D6', bg: f.kind === k ? '#E4EDFB' : '#FFFFFF', pick: () => this.setState({ error: '', form: Object.assign({}, f, { kind: k }) }) })),
      valueLabel: f.kind === 'debt' ? 'Valor da parcela (R$)' : f.kind === 'extra' ? 'Valor (R$)' : 'Valor por mês (R$)',
      debtPreview: n > 0 && n < 1200 ? n + (n === 1 ? ' parcela' : ' parcelas') + (v ? ', ' + brl(n * v) + ' no total' : '') : 'A última parcela não pode vir antes da primeira.',
      nameRef: this.nameRef, setName: this.field('name'), setValue: this.field('value'), setSm: this.setStart('sm'), setSy: this.setStart('sy'), setEm: this.field('em'), setEy: this.field('ey'),
      save: (e) => this.save(e), close: () => this.setState({ form: null, error: '' }), formKey: (e) => { if (e.key === 'Escape') this.setState({ form: null, error: '' }); },
      remove: () => this.put({ items: items.filter((x) => x.id !== f.id) }, { form: null })
    };
  }

  render() { return view(this.renderVals()); }
}

const view = (v) => html`
<div class="wrap" style="box-sizing: border-box; max-width: 1304px; margin: 0 auto; padding: 24px 32px 48px; display: flex; flex-direction: column; gap: 20px; font-family: Figtree, 'Segoe UI', sans-serif; color: #10233A">

<header style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px">
<div style="font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; margin-right: auto; font-weight: 700; font-size: 26px">Fôlego</div>
<div style="display: flex; gap: 8px">
<button type="button" onClick=${v.exportData} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px">Exportar</button>
<button type="button" onClick=${v.pickImport} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px">Importar</button>
<input type="file" accept=".json,application/json" ref=${v.fileRef} onChange=${v.pickFile} tabindex="-1" aria-hidden="true" aria-label="Arquivo de backup" style="display: none" />
</div>
<button type="button" class="add" onClick=${v.addAny} style="min-height: 48px; padding: 0 20px; border: 0; border-radius: 12px; background: #1F5EDB; color: #FFFFFF; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">Adicionar gasto</button>
</header>

${v.hasNotice && html`
<div role="status" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 8px 6px 16px; border-radius: 12px; background: #BFE5DB; color: #0E4A3D; font-size: 15px; font-weight: 600">
<span style="min-width: 0; padding: 6px 0; overflow-wrap: anywhere">${v.notice}</span>
<button type="button" onClick=${v.closeNotice} style="min-height: 44px; padding: 0 12px; border: 0; border-radius: 10px; background: transparent; color: #0E4A3D; font: inherit; font-weight: 700; cursor: pointer">Fechar</button>
</div>
`}

${v.hasExample && html`
<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 16px; padding: 6px 8px 6px 16px; border-radius: 12px; background: #D8E3F0; font-size: 15px">
<span style="padding: 6px 0">Os valores abaixo são de exemplo.</span>
<button type="button" onClick=${v.clearExample} style="min-height: 44px; padding: 0 12px; border: 0; border-radius: 10px; background: transparent; color: #17407E; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer">Limpar e usar os meus</button>
</div>
`}

<div style="display: flex; flex-wrap: wrap; gap: 20px">
<section aria-live="polite" style="box-sizing: border-box; flex: 999 1 560px; min-width: min(100%, 300px); padding: 36px 32px; border-radius: 18px; background: ${v.heroBg}; color: ${v.heroFg}; display: flex; flex-direction: column; justify-content: center; gap: 16px">
<h1 class="big" style="margin: 0; max-width: 17em; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 46px; line-height: 1.08; text-wrap: balance">${v.headline}</h1>
<p style="margin: 0; max-width: 56ch; font-size: 18px; line-height: 1.5; color: ${v.heroSub}">${v.subline}</p>
</section>
<section style="box-sizing: border-box; min-width: 0; padding: 24px; border-radius: 18px; background: #FFFFFF; flex: 1 1 340px; display: flex; flex-direction: column; gap: 22px">
<div style="display: flex; flex-direction: column; gap: 8px">
<label for="renda" style="font-size: 16px; font-weight: 600">Renda base por mês</label>
<div style="display: flex; align-items: center; gap: 10px; box-sizing: border-box; height: 68px; padding: 0 16px; border: 2px solid #1F5EDB; border-radius: 14px">
<span style="font-size: 20px; color: #4B5F76">R$</span>
<input id="renda" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value=${v.incomeText} onInput=${v.setIncome} onBlur=${v.fmtIncome} style="flex: 1 1 0; min-width: 0; height: 56px; padding: 0; border: 0; background: transparent; color: #10233A; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-size: 34px; font-weight: 700" />
</div>
<p style="margin: 0; font-size: 14px; line-height: 1.45; color: #4B5F76">${v.incomeNote}</p>
<button type="button" onClick=${v.addIncome} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap">Adicionar renda extra</button>
</div>
<div style="display: flex; flex-direction: column; gap: 4px">
<label for="limite" style="font-size: 16px; font-weight: 600">Segurar quando passar de ${v.limit}% da renda base</label>
<input id="limite" type="range" min="50" max="90" step="5" value=${v.limit} onInput=${v.setLimit} style="width: 100%; height: 44px; margin: 0; accent-color: #1F5EDB" />
</div>
</section>
</div>

<section style="box-sizing: border-box; min-width: 0; padding: 24px; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; gap: 20px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px 24px">
<h2 style="margin: 0; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 22px; line-height: 1.2">Próximos 12 meses</h2>
<div style="display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 14px; color: #33475E"><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 3px; background: #17365C"></span>Contas fixas</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 3px; background: #4C86E0"></span>Assinaturas</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 3px; background: #DB6A2E"></span>Dívidas</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 3px; background: #9DB4CC"></span>Despesas do mês</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 3px; background: #A9DACD"></span>Renda extra</span></div>
</div>
<div class="desk" tabindex="0" role="region" aria-label="Linha do tempo dos próximos 12 meses" style="overflow-x: auto">
<div class="tl-in">
<div class="tl">
<div class="tl-left">
<div style="position: relative; height: 210px">
${v.hasIncome && html`
<div style="position: absolute; left: 0; top: ${v.incomeTop}; font-size: 13px; line-height: 16px; color: #33475E">Renda base</div>
<div style="position: absolute; left: 0; top: ${v.limitTop}; font-size: 13px; line-height: 16px; font-weight: 700; color: #A33B0B">Limite ${v.limit}%</div>
`}
</div>
<div style="display: flex; flex-direction: column; gap: 6px; padding-top: 8px; font-size: 13px; line-height: 20px; color: #4B5F76"><div>Mês</div><div>Sobra</div></div>
</div>
<div style="position: relative; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr))">
${v.months.map((m) => html`
<button type="button" class="row" onClick=${m.pick} aria-pressed=${m.selected} aria-label=${m.aria} style="position: relative; min-width: 0; padding: 10px 0 10px; border: 0; border-radius: 12px; background: ${m.bg}; color: #10233A; font: inherit; cursor: pointer; display: flex; flex-direction: column; align-items: center">
<span style="position: relative; width: 60%; height: 200px; display: flex; flex-direction: column-reverse; gap: 2px; border-radius: 6px; overflow: hidden">
<span style="position: absolute; left: 0; right: 0; bottom: 0; height: ${m.hi}; background: #A9DACD"></span>
<span style="position: absolute; left: 0; right: 0; bottom: 0; height: ${m.hb}; background: #E3EAF2"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hf}; background: #17365C"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hs}; background: #4C86E0"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hd}; background: #DB6A2E"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hx}; background: #9DB4CC"></span>
</span>
<span style="margin-top: 8px; font-size: 15px; line-height: 20px; font-weight: 700">${m.short}</span>
<span style="margin-top: 6px; font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums; white-space: nowrap">${m.left}</span>
<span style="margin-top: 6px; padding: 0 8px; border-radius: 7px; font-size: 13px; line-height: 24px; font-weight: 700; background: ${m.pillBg}; color: ${m.pillFg}">${m.pill}</span>
</button>
`)}
${v.hasIncome && html`
<div aria-hidden="true" style="position: absolute; left: 0; right: 0; top: ${v.incomeLine}; border-top: 1px solid #7D90A6; pointer-events: none"></div>
`}
${v.hasIncome && html`
<div aria-hidden="true" style="position: absolute; left: 0; right: 0; top: ${v.limitLine}; border-top: 2px dashed #A33B0B; pointer-events: none"></div>
`}
</div>
</div>
<div style="display: flex; flex-direction: column; margin-top: 16px">
${v.bonuses.map((d) => html`
<div class="tl" style="border-top: 1px solid #E1E8F0">
<button type="button" class="tl-left row" onClick=${d.edit} aria-label=${d.editLabel} style="min-width: 0; min-height: 64px; padding: 8px 10px 8px 0; border: 0; color: #10233A; font: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; justify-content: center; gap: 2px">
<span style="max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 600">${d.name}</span>
<span style="font-size: 13px; color: #4B5F76; font-variant-numeric: tabular-nums">${d.info}</span>
</button>
<div style="display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: center">
${d.visible && html`<div style="grid-column: ${d.col}; box-sizing: border-box; height: 32px; margin: 0 5px; padding: 0 6px; border-radius: 8px; background: #BFE5DB; color: #0E4A3D; font-size: 13px; line-height: 32px; font-weight: 700; text-align: right; white-space: nowrap; overflow: hidden">${d.until}</div>`}
${d.hidden && html`<div style="grid-column: 1 / -1; padding: 0 10px; font-size: 14px; color: #4B5F76">${d.outside}</div>`}
</div>
</div>
`)}
${v.debts.map((d) => html`
<div class="tl" style="border-top: 1px solid #E1E8F0">
<button type="button" class="tl-left row" onClick=${d.edit} aria-label=${d.editLabel} style="min-width: 0; min-height: 64px; padding: 8px 10px 8px 0; border: 0; color: #10233A; font: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; justify-content: center; gap: 2px">
<span style="max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 600">${d.name}</span>
<span style="font-size: 13px; color: #4B5F76; font-variant-numeric: tabular-nums">${d.info}</span>
</button>
<div style="display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: center">
${d.visible && html`<div style="grid-column: ${d.col}; box-sizing: border-box; height: 32px; margin: 0 5px; padding: 0 9px; border-radius: 8px; background: #F6CDB4; color: #6B2A08; font-size: 13px; line-height: 32px; font-weight: 700; text-align: right; white-space: nowrap; overflow: hidden">${d.until}</div>`}
${d.hidden && html`<div style="grid-column: 1 / -1; padding: 0 10px; font-size: 14px; color: #4B5F76">${d.outside}</div>`}
</div>
</div>
`)}
</div>
</div>
</div>
<div class="mob" style="flex-direction: column; gap: 16px">
${v.hasIncome && html`<p style="margin: 0; font-size: 14px; line-height: 1.45; color: #4B5F76">Fundo cinza: renda base. Traço vermelho: limite de ${v.limit}%.</p>`}
<div style="display: flex; flex-direction: column; gap: 2px">
${v.months.map((m) => html`
<button type="button" class="row" onClick=${m.pick} aria-pressed=${m.selected} aria-label=${m.aria} style="display: grid; grid-template-columns: 52px minmax(0, 1fr) 84px; align-items: center; gap: 10px; min-height: 56px; padding: 8px; border: 0; border-radius: 12px; background: ${m.bg}; color: #10233A; font: inherit; text-align: left; cursor: pointer">
<span style="font-size: 15px; font-weight: 700">${m.short}</span>
<span style="min-width: 0; display: flex; flex-direction: column; gap: 4px">
<span style="position: relative; padding: 3px 0">
<span style="position: relative; display: flex; gap: 2px; height: 14px; border-radius: 4px; overflow: hidden">
<span style="position: absolute; top: 0; bottom: 0; left: 0; width: ${m.hi}; background: #A9DACD"></span>
<span style="position: absolute; top: 0; bottom: 0; left: 0; width: ${m.hb}; background: #E3EAF2"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hf}; background: #17365C"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hs}; background: #4C86E0"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hd}; background: #DB6A2E"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hx}; background: #9DB4CC"></span>
</span>
${v.hasIncome && html`<span style="position: absolute; top: 0; bottom: 0; left: ${v.limitRow}; width: 2px; background: #A33B0B"></span>`}
</span>
<span style="font-size: 13px; line-height: 18px; color: #33475E; font-variant-numeric: tabular-nums; white-space: nowrap">${m.leftText}</span>
</span>
<span style="justify-self: end; padding: 0 8px; border-radius: 7px; font-size: 13px; line-height: 24px; font-weight: 700; background: ${m.pillBg}; color: ${m.pillFg}">${m.pill}</span>
</button>
`)}
</div>
<div style="display: flex; flex-direction: column">
${v.spans.map((d) => html`
<button type="button" class="row" onClick=${d.edit} aria-label=${d.editLabel} style="display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 64px; padding: 8px; border: 0; border-top: 1px solid #E1E8F0; background: transparent; color: #10233A; font: inherit; text-align: left; cursor: pointer">
<span style="min-width: 0; display: flex; flex-direction: column; gap: 2px">
<span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 600">${d.name}</span>
<span style="font-size: 13px; color: #4B5F76; font-variant-numeric: tabular-nums">${d.info}</span>
</span>
${d.visible && html`<span style="flex: 0 0 auto; padding: 0 9px; border-radius: 8px; background: ${d.chipBg}; color: ${d.chipFg}; font-size: 13px; line-height: 32px; font-weight: 700; white-space: nowrap">${d.range}</span>`}
${d.hidden && html`<span style="flex: 0 1 auto; max-width: 55%; font-size: 13px; line-height: 1.35; color: #4B5F76; text-align: right">${d.outside}</span>`}
</button>
`)}
</div>
</div>
${(v.noneHere || v.hasOthers) && html`
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px">
${v.noneHere && html`<p style="margin: 0; font-size: 15px; line-height: 1.45; color: #4B5F76">${v.noneText}</p>`}
${v.hasOthers && html`<button type="button" onClick=${v.toggleOthers} style="min-height: 44px; padding: 0 4px; border: 0; border-radius: 10px; background: transparent; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; cursor: pointer">${v.othersLabel}</button>`}
</div>
`}
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding-top: 16px; border-top: 1px solid #E1E8F0">
<div style="font-size: 16px; line-height: 1.45">${v.debtSummary}</div>
<div style="display: flex; flex-wrap: wrap; gap: 10px">
<button type="button" onClick=${v.addIncome} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap">Adicionar renda extra</button>
<button type="button" onClick=${v.addDebt} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap">Adicionar dívida</button>
</div>
</div>
</section>

<section style="box-sizing: border-box; min-width: 0; padding: 24px; border-radius: 18px; background: #FFFFFF; display: flex; flex-wrap: wrap; gap: 28px 56px">
<div style="flex: 999 1 460px; min-width: min(100%, 280px); display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; align-items: center; gap: 8px">
<button type="button" aria-label="Mês anterior" onClick=${v.prev} disabled=${v.noPrev} style="width: 44px; height: 44px; padding: 0; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #10233A; cursor: pointer"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4 6 9l5 5"></path></svg></button>
<h2 style="margin: 0; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 22px; line-height: 1.2; flex: 0 1 auto; min-width: 9em; text-align: center">${v.selName}</h2>
<button type="button" aria-label="Próximo mês" onClick=${v.next} disabled=${v.noNext} style="width: 44px; height: 44px; padding: 0; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #10233A; cursor: pointer"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 4 5 5-5 5"></path></svg></button>
</div>
<div>
<div style="font-size: 16px; color: #4B5F76">${v.selLabel}</div>
<div style="font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 52px; line-height: 1.1">${v.selLeft}</div>
</div>
<div style="display: flex; flex-direction: column; gap: 8px">
<div style="position: relative; padding: 5px 0">
<div aria-hidden="true" style="position: relative; display: flex; gap: 2px; height: 22px; border-radius: 7px; overflow: hidden; background: #E3EAF2">
<div style="position: absolute; top: 0; bottom: 0; left: 0; width: ${v.sel.wi}; background: #A9DACD"></div>
<div style="position: absolute; top: 0; bottom: 0; left: 0; width: ${v.sel.wb}; background: #E3EAF2"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.wf}; background: #17365C"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.ws}; background: #4C86E0"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.wd}; background: #DB6A2E"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.wx}; background: #9DB4CC"></div>
</div>
<div aria-hidden="true" style="position: absolute; top: 0; bottom: 0; left: ${v.limitLeft}; width: 3px; border-radius: 2px; background: #A33B0B"></div>
</div>
<div style="font-size: 16px; line-height: 1.45">${v.selText}</div>
</div>
</div>
<div style="flex: 1 1 340px; display: flex; flex-direction: column; justify-content: center">
${v.breakdown.map((b) => html`
<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 46px; border-bottom: 1px solid #E1E8F0; font-size: 16px; font-weight: ${b.weight}">
<span style="display: inline-flex; align-items: center; gap: 9px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 3px; background: ${b.color}"></span>${b.label}</span>
<span style="font-variant-numeric: tabular-nums; white-space: nowrap">${b.value}</span>
</div>
`)}
</div>
</section>

<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); gap: 20px; align-items: start">
<section style="box-sizing: border-box; min-width: 0; padding: 24px; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px">
<div style="display: flex; flex-direction: column; gap: 2px; min-width: 0">
<h2 style="margin: 0; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 22px; line-height: 1.2; font-size: 19px">Contas fixas</h2>
<div style="font-size: 15px; color: #4B5F76; font-variant-numeric: tabular-nums">${v.fixedTotal}</div>
</div>
<button type="button" onClick=${v.addFixed} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap">Adicionar</button>
</div>

${v.noFixed && html`<p style="margin: 0; padding: 16px 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Aluguel, energia, internet: o que chega todo mês.</p>`}
<div style="display: flex; flex-direction: column">
${v.fixed.map((it) => html`
<div style="display: flex; align-items: center; border-top: 1px solid #E1E8F0; opacity: ${it.opacity}">
<button type="button" class="row" onClick=${it.edit} aria-label=${it.editLabel} style="flex: 1 1 0; min-width: 0; min-height: 52px; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 0 6px; border: 0; background: transparent; color: #10233A; font: inherit; font-size: 16px; text-align: left; cursor: pointer">
<span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">${it.name}</span>
<span style="font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap">${it.valueText}</span>
</button>
</div>
`)}
</div>
</section>
<section style="box-sizing: border-box; min-width: 0; padding: 24px; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px">
<div style="display: flex; flex-direction: column; gap: 2px; min-width: 0">
<h2 style="margin: 0; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 22px; line-height: 1.2; font-size: 19px">Assinaturas</h2>
<div style="font-size: 15px; color: #4B5F76; font-variant-numeric: tabular-nums">${v.subsTotal}</div>
</div>
<button type="button" onClick=${v.addSub} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap">Adicionar</button>
</div>
<p style="margin: 0; font-size: 14px; line-height: 1.45; color: #4B5F76">Desmarque uma para ver quanto sobraria sem ela.</p>
${v.noSubs && html`<p style="margin: 0; padding: 16px 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Streaming, música, academia: o que renova sozinho.</p>`}
<div style="display: flex; flex-direction: column">
${v.subs.map((it) => html`
<div style="display: flex; align-items: center; border-top: 1px solid #E1E8F0; opacity: ${it.opacity}">
<label style="flex: 0 0 44px; height: 44px; display: flex; align-items: center; justify-content: center; cursor: pointer"><input type="checkbox" aria-label=${it.toggleLabel} checked=${it.on} onChange=${it.toggle} style="width: 20px; height: 20px; margin: 0; accent-color: #1F5EDB" /></label><button type="button" class="row" onClick=${it.edit} aria-label=${it.editLabel} style="flex: 1 1 0; min-width: 0; min-height: 52px; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 0 6px; border: 0; background: transparent; color: #10233A; font: inherit; font-size: 16px; text-align: left; cursor: pointer">
<span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">${it.name}</span>
<span style="font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap">${it.valueText}</span>
</button>
</div>
`)}
</div>
</section>
<section style="box-sizing: border-box; min-width: 0; padding: 24px; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px">
<div style="display: flex; flex-direction: column; gap: 2px; min-width: 0">
<h2 style="margin: 0; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 22px; line-height: 1.2; font-size: 19px">Despesas do mês</h2>
<div style="font-size: 15px; color: #4B5F76; font-variant-numeric: tabular-nums">${v.extrasTotal}</div>
</div>
<button type="button" onClick=${v.addExtra} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap">Adicionar</button>
</div>

${v.noExtras && html`<p style="margin: 0; padding: 16px 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Nenhuma despesa avulsa neste mês.</p>`}
<div style="display: flex; flex-direction: column">
${v.extras.map((it) => html`
<div style="display: flex; align-items: center; border-top: 1px solid #E1E8F0; opacity: ${it.opacity}">
<button type="button" class="row" onClick=${it.edit} aria-label=${it.editLabel} style="flex: 1 1 0; min-width: 0; min-height: 52px; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 0 6px; border: 0; background: transparent; color: #10233A; font: inherit; font-size: 16px; text-align: left; cursor: pointer">
<span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">${it.name}</span>
<span style="font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap">${it.valueText}</span>
</button>
</div>
`)}
</div>
</section>
</div>

${v.open && html`
<div style="position: fixed; inset: 0; z-index: 10; box-sizing: border-box; padding: 16px; overflow-y: auto; display: flex; background: rgba(16, 35, 58, 0.55)">
<form role="dialog" aria-modal="true" aria-label=${v.formTitle} onSubmit=${v.save} onKeyDown=${v.formKey} style="box-sizing: border-box; width: 100%; max-width: 480px; margin: auto; padding: 24px; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; gap: 18px">
<h2 style="margin: 0; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 22px; line-height: 1.2">${v.formTitle}</h2>
${v.isNew && html`
<div role="group" aria-label="Tipo de gasto" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px">
${v.kinds.map((k) => html`
<button type="button" aria-pressed=${k.on} onClick=${k.pick} style="min-height: 46px; padding: 10px 12px; border: 2px solid ${k.border}; border-radius: 10px; background: ${k.bg}; color: #10233A; font: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 3px">
<span style="font-size: 15px; font-weight: 600">${k.label}</span>
<span style="font-size: 13px; line-height: 1.35; color: #4B5F76">${k.hint}</span>
</button>
`)}
</div>
`}
${v.isNewIncome && html`
<div role="group" aria-label="Sugestões de nome" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px">
${v.names.map((k) => html`
<button type="button" aria-pressed=${k.on} onClick=${k.pick} style="min-height: 46px; padding: 0 4px; border: 2px solid ${k.border}; border-radius: 10px; background: ${k.bg}; color: #10233A; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer">${k.label}</button>
`)}
</div>
`}
<div style="display: flex; flex-direction: column; gap: 6px">
<label for="f-nome" style="font-size: 14px; font-weight: 600">Nome</label>
<input id="f-nome" ref=${v.nameRef} type="text" autocomplete="off" value=${v.form.name} onInput=${v.setName} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px" />
</div>
<div style="display: flex; flex-direction: column; gap: 6px">
<label for="f-valor" style="font-size: 14px; font-weight: 600">${v.valueLabel}</label>
<input id="f-valor" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value=${v.form.value} onInput=${v.setValue} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px" />
</div>
${v.isDebt && html`
<div style="display: flex; flex-direction: column; gap: 16px">
<fieldset style="margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Primeira parcela</legend>
<div style="display: flex; gap: 8px">
<select aria-label="Primeira parcela: mês" value=${v.form.sm} onChange=${v.setSm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input aria-label="Primeira parcela: ano" type="number" min="2000" max="2100" value=${v.form.sy} onInput=${v.setSy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
<fieldset style="margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Última parcela</legend>
<div style="display: flex; gap: 8px">
<select aria-label="Última parcela: mês" value=${v.form.em} onChange=${v.setEm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input aria-label="Última parcela: ano" type="number" min="2000" max="2100" value=${v.form.ey} onInput=${v.setEy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
<div aria-live="polite" style="font-size: 15px; font-weight: 600; color: #6B2A08">${v.debtPreview}</div>
</div>
`}
${v.isIncome && html`
<div style="display: flex; flex-direction: column; gap: 16px">
<fieldset style="margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Primeiro mês</legend>
<div style="display: flex; gap: 8px">
<select aria-label="Primeiro mês: mês" value=${v.form.sm} onChange=${v.setSm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input aria-label="Primeiro mês: ano" type="number" min="2000" max="2100" value=${v.form.sy} onInput=${v.setSy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
<fieldset style="margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Último mês</legend>
<div style="display: flex; gap: 8px">
<select aria-label="Último mês: mês" value=${v.form.em} onChange=${v.setEm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input aria-label="Último mês: ano" type="number" min="2000" max="2100" value=${v.form.ey} onInput=${v.setEy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
<div aria-live="polite" style="font-size: 15px; font-weight: 600; color: #0E4A3D">${v.incomePreview}</div>
</div>
`}
${v.isExtra && html`
<fieldset style="margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Mês da despesa</legend>
<div style="display: flex; gap: 8px">
<select aria-label="Mês da despesa: mês" value=${v.form.sm} onChange=${v.setSm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input aria-label="Mês da despesa: ano" type="number" min="2000" max="2100" value=${v.form.sy} onInput=${v.setSy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border: 1px solid #8496AB; border-radius: 10px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
`}
${v.hasError && html`<div role="alert" style="font-size: 15px; font-weight: 600; color: #A33B0B">${v.error}</div>`}
<div style="display: flex; flex-wrap: wrap; gap: 10px">
<button type="submit" style="flex: 1 1 140px; min-height: 48px; border: 0; border-radius: 12px; background: #1F5EDB; color: #FFFFFF; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">Salvar</button>
<button type="button" onClick=${v.close} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px">Cancelar</button>
${v.isEdit && html`<button type="button" onClick=${v.remove} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px; color: #A33B0B">Excluir</button>`}
</div>
</form>
</div>
`}

${v.importing && html`
<div style="position: fixed; inset: 0; z-index: 10; box-sizing: border-box; padding: 16px; overflow-y: auto; display: flex; background: rgba(16, 35, 58, 0.55)">
<div role="dialog" aria-modal="true" aria-label="Substituir os dados deste aparelho?" onKeyDown=${v.importKey} style="box-sizing: border-box; width: 100%; max-width: 480px; margin: auto; padding: 24px; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; gap: 16px">
<h2 style="margin: 0; font-family: 'Bricolage Grotesque', 'Trebuchet MS', sans-serif; font-weight: 700; font-size: 22px; line-height: 1.2">Substituir os dados deste aparelho?</h2>
<div style="display: flex; flex-direction: column; gap: 10px; font-size: 16px; line-height: 1.45">
<div><strong>No arquivo:</strong> <span>${v.fileInfo}</span></div>
<div><strong>Aqui:</strong> <span>${v.hereInfo}</span></div>
</div>
${v.hasImportWarn && html`<div role="alert" style="font-size: 15px; line-height: 1.45; font-weight: 600; color: #A33B0B">${v.importWarn}</div>`}
<p style="margin: 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Tudo o que está aqui sai e entra o que está no arquivo.</p>
<div style="display: flex; flex-wrap: wrap; gap: 10px">
<button type="button" onClick=${v.applyImport} style="flex: 1 1 140px; min-height: 48px; border: 0; border-radius: 12px; background: #1F5EDB; color: #FFFFFF; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">Substituir</button>
<button type="button" onClick=${v.cancelImport} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 10px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px">Cancelar</button>
</div>
</div>
</div>
`}
</div>
`;

render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
