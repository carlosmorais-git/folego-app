import { html, render, Component } from './vendor/htm-preact.js';

const MES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const KEY = 'folego:v1';
// Versão do app. Suba a cada publicação: correção 1.0.1, recurso novo 1.1.0, mudança que quebra backups 2.0.0.
const VERSION = '2.3.1';
const KINDS = { fixed: 'Conta fixa', sub: 'Assinatura', debt: 'Dívida', extra: 'Despesa do mês', income: 'Renda extra' };
const HINT = { fixed: 'Todo mês: aluguel, luz, internet', sub: 'Renova sozinha: streaming, academia', debt: 'Parcelas com fim: cartão, empréstimo', extra: 'Só em um mês: IPVA, presente' };
// Cor só quando informa: gastos em tons de tinta, laranja só para dívidas, verde para folga.
const COR = { fixed: '#10233A', sub: '#5D7590', debt: '#DB6A2E', extra: '#A3B3C4', bonus: '#7FC4A4', base: '#E8EDF2' };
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
// Conta paga: o item guarda paid = { mês: 'AAAA-MM-DD' }, com o dia em que o pagamento foi marcado.
// Vale para conta fixa, assinatura, dívida (dentro do período) e despesa do mês (só no mês dela).
const today = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
const dmy = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
const keepPaid = (paid, start, end) => {
  const out = {};
  Object.keys(paid && typeof paid === 'object' ? paid : {}).forEach((k) => {
    const m = Number(k), at = paid[k];
    if (isMonth(m) && m >= start && m <= end && typeof at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(at)) out[m] = at;
  });
  return Object.keys(out).length ? out : null;
};
const payRange = (x) => (x.kind === 'debt' ? [x.start, x.end] : x.kind === 'extra' ? [x.month, x.month] : x.kind === 'income' ? null : [24000, 25211]);
// Despesa do mês pode ser uma fatura que já inclui gastos cadastrados: eles não contam duas vezes.
// Valem contas fixas, assinaturas, parcelas ativas no mês e outras despesas do mesmo mês.
const billable = (y, m) => y.kind === 'fixed' || y.kind === 'sub' || y.kind === 'debt' && y.start <= m && y.end >= m || y.kind === 'extra' && y.month === m;
const inBill = (e, items) => items.filter((y) => y.id !== e.id && (e.less || []).includes(y.id) && billable(y, e.month));
const BILL_TABS = [['fixed', 'Contas fixas'], ['sub', 'Assinaturas'], ['debt', 'Parcelas'], ['extra', 'Despesas do mês']];
const net = (e, items) => Math.max(0, e.value - inBill(e, items).reduce((t, y) => t + y.value, 0));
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
    if (x.kind === 'extra') {
      it.month = x.month;
      const less = Array.isArray(x.less) ? x.less.filter((s) => typeof s === 'string').slice(0, 200) : [];
      if (less.length) it.less = less;
    }
    const pr = payRange(it), paid = pr ? keepPaid(x.paid, pr[0], pr[1]) : null;
    if (paid) it.paid = paid;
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
  componentWillUnmount() { window.removeEventListener('storage', this.onStorage); document.documentElement.classList.remove('lock'); }
  // Com formulário ou importação aberta, o fundo não rola.
  componentDidUpdate() { this.focusName(); document.documentElement.classList.toggle('lock', !!(this.state.form || this.state.pending)); }
  focusName() { if (this.wantFocus && this.nameEl && this.nameEl.isConnected) { this.wantFocus = false; this.nameEl.focus(); } }

  put(patch, extra) {
    const data = Object.assign({}, this.state.data, { updatedAt: Date.now() }, patch);
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
    this.setState(Object.assign({ data }, extra));
  }
  async exportData() {
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    const name = 'folego-' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.json';
    const text = JSON.stringify({ app: 'folego', version: 1, appVersion: VERSION, exportedAt: d.toISOString(), data: this.state.data }, null, 2);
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
      sm: String(start % 12), sy: String(Math.floor(start / 12)), em: String(end % 12), ey: String(Math.floor(end / 12)), less: it && it.less ? it.less.slice() : [] } });
  }
  toggleLess(id) {
    const f = this.state.form, less = f.less.includes(id) ? f.less.filter((x) => x !== id) : f.less.concat(id);
    this.setState({ error: '', form: Object.assign({}, f, { less }) });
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
    const items = this.state.data.items, old = items.find((x) => x.id === f.id);
    const less = f.kind === 'extra' ? inBill({ id: f.id, less: f.less, month: start }, items) : [];
    if (!error && less.reduce((t, y) => t + y.value, 0) > value) error = 'O que você marcou passa do valor da despesa.';
    if (error) return this.setState({ error });
    const it = { id: f.id || 'i' + Date.now(), kind: f.kind, name, value, on: old ? old.on : true };
    if (span) { it.start = start; it.end = end; }
    if (f.kind === 'extra') it.month = start;
    if (less.length) it.less = less.map((y) => y.id);
    const pr = payRange(it), paid = old && pr ? keepPaid(old.paid, pr[0], pr[1]) : null;
    if (paid) it.paid = paid;
    this.put({ items: old ? items.map((x) => (x.id === f.id ? it : x)) : items.concat(it) }, { form: null, error: '' });
  }
  payAll(ids, m) {
    const at = today();
    this.put({ items: this.state.data.items.map((x) => (ids.includes(x.id) && !(x.paid && x.paid[m]) ? Object.assign({}, x, { paid: Object.assign({}, x.paid, { [m]: at }) }) : x)) });
  }
  togglePaid(id, m) {
    this.put({ items: this.state.data.items.map((x) => {
      if (x.id !== id) return x;
      const paid = Object.assign({}, x.paid), y = Object.assign({}, x);
      if (paid[m]) delete paid[m]; else paid[m] = today();
      if (Object.keys(paid).length) y.paid = paid; else delete y.paid;
      return y;
    }) });
  }

  renderVals() {
    const { data, form, incomeText, error, pending, notice } = this.state;
    const { income, limit, items } = data, base = now(), sel = this.state.sel;
    const sum = (a) => a.reduce((t, x) => t + x.value, 0);
    const of = (k) => items.filter((x) => x.kind === k);
    const F = sum(of('fixed')), S = sum(of('sub').filter((x) => x.on));
    const rows = Array.from({ length: 12 }, (_, i) => {
      const m = base + i;
      const d = sum(of('debt').filter((x) => x.start <= m && x.end >= m)), x = of('extra').filter((e) => e.month === m).reduce((t, e) => t + net(e, items), 0);
      const bonus = sum(of('income').filter((e) => e.start <= m && e.end >= m)), inc = income + bonus;
      const total = F + S + d + x, pct = income > 0 ? total / income * 100 : 0;
      const st = income <= 0 ? 'none' : pct > limit ? 'hold' : pct > limit - 10 ? 'warn' : 'ok';
      return { m, d, x, bonus, inc, total, pct, st, left: inc - total };
    });
    const max = Math.max(...rows.map((r) => Math.max(r.inc, r.total)), 1), hasIncome = income > 0;
    const h = (v) => (v / max * 100) + '%';
    const PILL = { hold: ['Segurar', '#A33B0B', '#A33B0B'], warn: ['Atenção', '#B47A0A', '#7A5200'], ok: ['Livre', '#2E7D5B', '#1D5A40'], none: ['Sem renda', '#8396AB', '#4B5F76'] };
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
    const extras = of('extra').filter((x) => x.month === r.m), off = of('sub').filter((x) => !x.on);
    const debts = of('debt').slice().sort((a, b) => a.end - b.end), monthDebts = debts.filter((x) => x.start <= r.m && x.end >= r.m);
    // Pago no mês m: marcado no próprio item ou numa fatura paga daquele mês que o inclui.
    const billOf = (x, m) => of('extra').find((e) => e.month === m && inBill(e, items).some((y) => y.id === x.id));
    const paidIn = (x, m) => { const b = billOf(x, m); return !!(x.paid && x.paid[m]) || !!(b && b.paid && b.paid[m]); };
    const nLeft = (x) => { let k = 0; for (let m = Math.max(x.start, base); m <= x.end; m++) if (!paidIn(x, m)) k++; return k; };
    // Contas do mês selecionado: o que se paga à parte. Quem está numa fatura acompanha a fatura.
    const payable = of('fixed').concat(of('sub').filter((x) => x.on), monthDebts, extras).filter((x) => !billOf(x, r.m));
    const unpaid = payable.filter((x) => !paidIn(x, r.m)), month = MES[r.m % 12];
    const pay = (x) => {
      const b = billOf(x, r.m), at = x.paid && x.paid[r.m], bAt = b && b.paid && b.paid[r.m];
      if (x.kind === 'sub' && !x.on) return { canPay: false, payNote: '' };
      if (b) return { canPay: false, paidByBill: !!bAt, payNote: (bAt ? 'Paga com ' : 'Entra em ') + b.name, payColor: bAt ? '#1D5A40' : '#4B5F76' };
      return { canPay: true, paid: !!at, payNote: at ? 'Paga em ' + dmy(at).slice(0, 5) : '', payColor: '#1D5A40',
        payLabel: at ? 'Desfazer pagamento de ' + x.name + ', paga em ' + dmy(at) : 'Marcar como paga: ' + x.name, togglePay: () => this.togglePaid(x.id, r.m) };
    };
    const list = (arr) => arr.map((x) => {
      const bill = x.kind === 'extra' ? inBill(x, items) : [], val = bill.length ? net(x, items) : x.value;
      const k = x.kind === 'debt' ? r.m - x.start + 1 : 0, n = x.kind === 'debt' ? x.end - x.start + 1 : 0;
      return Object.assign({ name: x.name, on: x.on, valueText: brl(val), opacity: x.on ? '1' : '0.62', canToggle: x.kind === 'sub',
        hasNote: bill.length > 0 || k > 0, note: k ? 'Parcela ' + k + ' de ' + n : 'Fatura de ' + brl(x.value) + ', menos ' + brl(x.value - val) + ' já cadastrados',
        editLabel: 'Editar ' + x.name + ', ' + brl(val), toggleLabel: 'Contar ' + x.name + ' no cálculo', edit: () => this.openForm(x.kind, x),
        toggle: () => this.put({ items: items.map((y) => (y.id === x.id ? Object.assign({}, y, { on: !y.on }) : y)) }) }, pay(x));
    });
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
      outside: 'Começa em ' + mName(x.start), edit: () => this.openForm('income', x), editLabel: 'Editar renda extra ' + x.name, chipBg: '#D3EDE0', chipFg: '#1D5A40' }));
    const debtRows = debts.map((x) => {
      const k = nLeft(x);
      return Object.assign(span(x), { name: x.name, info: k ? brl0(x.value) + ' × ' + k : 'Quitada', until: 'até ' + mShort(x.end),
        outside: x.end < base ? 'Terminou em ' + mName(x.end) : 'Começa em ' + mName(x.start), edit: () => this.openForm('debt', x), editLabel: 'Editar dívida ' + x.name, chipBg: '#F6D5C2', chipFg: '#6B2A08' });
    });
    const all = this.state.allSpans, spans = bonuses.concat(debtRows), others = spans.filter((d) => !d.cur).length;
    const shown = (a) => (all ? a : a.filter((d) => d.cur));
    const TONE = { setup: '#10233A', calm: '#10233A', soon: '#7A5200', now: '#A33B0B' };
    const bands = rows.reduce((a, q, i) => { const b = a[a.length - 1]; if (b && b.st === q.st) b.z = i; else a.push({ st: q.st, a: i, z: i }); return a; }, []);
    const f = form || { name: '', value: '', sm: '0', sy: '', em: '0', ey: '' };
    const n = Number(f.ey) * 12 + Number(f.em) - Number(f.sy) * 12 - Number(f.sm) + 1, v = parse(f.value);
    const fm = Number(f.sy) * 12 + Number(f.sm), fless = f.less || [];
    // Outra fatura fica de fora da lista, para uma não incluir a outra.
    const billOpts = f.kind !== 'extra' ? [] : items.filter((y) => y.id !== f.id && billable(y, fm) && !(y.kind === 'extra' && y.less));
    const billOn = billOpts.filter((y) => fless.includes(y.id)), billLess = billOn.reduce((t, y) => t + y.value, 0);
    const tabs = BILL_TABS.filter((t) => billOpts.some((y) => y.kind === t[0]));
    const tab = (tabs.find((t) => t[0] === f.billTab) || tabs.find((t) => billOn.some((y) => y.kind === t[0])) || tabs[0] || [''])[0];
    const editing = f.id ? items.find((x) => x.id === f.id) : null, hist = editing && editing.paid ? editing.paid : {};
    const histKeys = Object.keys(hist).sort((a, b) => a - b), histText = histKeys.slice(-6).map((k) => mShort(Number(k)) + ' em ' + dmy(hist[k]));

    const inc = pending && pending.data, mine = data.updatedAt || 0, count = (k) => k + (k === 1 ? ' lançamento' : ' lançamentos');
    return {
      version: VERSION, exportData: () => this.exportData(), pickImport: () => { if (this.fileEl) this.fileEl.click(); }, pickFile: (e) => this.pickFile(e), fileRef: this.fileRef,
      notice, hasNotice: !!notice, closeNotice: () => this.setState({ notice: '' }),
      importing: !!pending, applyImport: () => this.applyImport(), cancelImport: () => this.setState({ pending: null }),
      importKey: (e) => { if (e.key === 'Escape') this.setState({ pending: null }); },
      fileInfo: inc ? when(inc.updatedAt) + ', ' + count(inc.items.length) : '', hereInfo: when(mine) + ', ' + count(items.length),
      importWarn: !inc ? '' : (inc.updatedAt < mine ? 'O arquivo é mais antigo do que os dados daqui. ' : '') + (pending.skipped ? count(pending.skipped) + (pending.skipped === 1 ? ' com erro ficará de fora.' : ' com erro ficarão de fora.') : ''),
      hasImportWarn: !!inc && (inc.updatedAt < mine || pending.skipped > 0),
      headline, subline, incomeText, limit, hasIncome, heroColor: TONE[tone],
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
        status: PILL[q.st][0], rule: PILL[q.st][1], fg: PILL[q.st][2], first: i === 0 || rows[i - 1].st !== q.st,
        selected: i === sel, ring: i === sel ? 'inset 0 0 0 2px #10233A' : 'none',
        aria: cap(mName(q.m)) + ': ' + PILL[q.st][0] + ', sobra ' + brl(q.left), pick: () => this.setState({ sel: i }) })),
      bands: bands.map((b) => ({ col: (b.a + 1) + ' / ' + (b.z + 2), label: PILL[b.st][0], rule: PILL[b.st][1], fg: PILL[b.st][2] })),
      debtSummary: !debts.length ? 'Nenhuma dívida cadastrada. Informe a parcela e quando ela termina.' : owed ? 'Faltam ' + brl(owed) + ' em parcelas. A última termina em ' + mName(lastEnd) + '.' : 'Todas as dívidas estão quitadas.',
      payTitle: 'Contas de ' + month,
      payStatus: !payable.length ? 'Nada para pagar em ' + month + '.' : !unpaid.length ? 'Tudo pago em ' + month + '.'
        : (payable.length - unpaid.length) + ' de ' + payable.length + ' pagas. Falta pagar ' + brl(sum(unpaid)) + '.' + (unpaid.length === payable.length ? ' Use o círculo ao lado de cada valor.' : ''),
      hasPayAll: unpaid.length > 1, payAll: () => this.payAll(unpaid.map((x) => x.id), r.m),
      selName: cap(mName(r.m)), selLabel: r.left < 0 ? 'Falta' : 'Sobra', selLeft: brl(Math.abs(r.left)),
      sel: { wf: w(F), ws: w(S), wd: w(r.d), wx: w(r.x), wb: w(income), wi: w(r.inc) },
      selText: income <= 0 ? 'Preencha a renda base para ver quanto está comprometido.' : p(r.pct) + ' da renda base comprometida. ' + (r.left < 0 ? 'As contas passam do que entra.' : r.st === 'hold' && r.bonus ? (r.total > income ? 'A renda extra cobre a diferença neste mês.' : 'Passou do limite de ' + limit + '%, mas a renda extra dá folga neste mês.') : r.st === 'hold' ? 'Passou do seu limite de ' + limit + '%.' : 'Ainda cabem ' + brl(income * limit / 100 - r.total) + ' até o seu limite.'),
      breakdown: [['Renda' + (r.bonus ? ' base' : ''), income, 'transparent']].concat(r.bonus ? [['Renda extra', r.bonus, COR.bonus]] : [], [['Contas fixas', F, COR.fixed], ['Assinaturas', S, COR.sub], ['Dívidas', r.d, COR.debt], ['Despesas do mês', r.x, COR.extra], ['Total de gastos', r.total, 'transparent']])
        .map((b) => ({ label: b[0], value: brl(b[1]), color: b[2], weight: b[0] === 'Total de gastos' ? '700' : '400' })),
      prev: () => this.setState({ sel: Math.max(0, sel - 1) }), next: () => this.setState({ sel: Math.min(11, sel + 1) }), noPrev: sel === 0, noNext: sel === 11,
      fixed: list(of('fixed')), subs: list(of('sub')), monthDebts: list(monthDebts), extras: list(extras),
      noFixed: !of('fixed').length, noSubs: !of('sub').length, noMonthDebts: !monthDebts.length, noExtras: !extras.length, noDebtsText: 'Nenhuma parcela em ' + month + '.',
      fixedTotal: brl(F) + ' por mês', subsTotal: brl(S) + ' por mês' + (off.length ? ', ' + brl(sum(off)) + ' a menos' : ''), debtsTotal: brl(r.d) + ' em ' + mName(r.m), extrasTotal: brl(r.x) + ' em ' + mName(r.m),
      addAny: () => this.openForm('fixed'), addFixed: () => this.openForm('fixed'), addSub: () => this.openForm('sub'), addDebt: () => this.openForm('debt'), addExtra: () => this.openForm('extra'),
      open: !!form, form: f, isNew: !!form && !f.id && f.kind !== 'income', isEdit: !!form && !!f.id, isDebt: f.kind === 'debt', isExtra: f.kind === 'extra', isIncome: f.kind === 'income', isNewIncome: !!form && !f.id && f.kind === 'income',
      names: ['Bico', '13º salário', 'Férias'].map((t) => ({ label: t, on: f.name === t, border: f.name === t ? '#1F5EDB' : '#B9C7D6', bg: f.name === t ? '#E4EDFB' : '#FFFFFF', pick: () => this.setState({ error: '', form: Object.assign({}, f, { name: t }) }) })),
      incomePreview: n > 0 && n < 1200 ? (n === 1 ? 'Entra só neste mês' : 'Entra por ' + n + ' meses' + (v ? ', ' + brl(n * v) + ' no total' : '')) + '.' : 'O último mês não pode vir antes do primeiro.', error, hasError: !!error,
      formTitle: f.id ? 'Editar ' + KINDS[f.kind].toLowerCase() : f.kind === 'income' ? 'Adicionar renda extra' : 'Adicionar gasto',
      kinds: Object.keys(KINDS).filter((k) => k !== 'income').map((k) => ({ label: KINDS[k], hint: HINT[k], on: f.kind === k, border: f.kind === k ? '#1F5EDB' : '#B9C7D6', bg: f.kind === k ? '#E4EDFB' : '#FFFFFF', pick: () => this.setState({ error: '', form: Object.assign({}, f, { kind: k }) }) })),
      valueLabel: f.kind === 'debt' ? 'Valor da parcela (R$)' : f.kind === 'extra' ? 'Valor (R$)' : 'Valor por mês (R$)',
      hasBillOpts: billOpts.length > 0, hasBillTabs: tabs.length > 1,
      billTabs: tabs.map((t) => { const k = billOn.filter((y) => y.kind === t[0]).length, on = t[0] === tab;
        return { label: t[1] + (k ? ' (' + k + ')' : ''), on, border: on ? '#1F5EDB' : '#B9C7D6', bg: on ? '#E4EDFB' : '#FFFFFF',
          pick: () => this.setState({ form: Object.assign({}, f, { billTab: t[0] }) }) }; }),
      billOpts: billOpts.filter((y) => y.kind === tab).map((y) => ({ name: y.name, valueText: brl(y.value), on: fless.includes(y.id), toggle: () => this.toggleLess(y.id) })),
      billPreview: !billLess ? '' : (billOn.length === 1 ? '1 item marcado, ' : billOn.length + ' itens marcados, ') + brl(billLess) + '. '
        + (billLess > v ? 'Passa do valor da despesa.' : 'Entra ' + brl(v - billLess) + ' como despesa do mês.'),
      hasPaidHist: histText.length > 0, paidHist: editing && editing.kind === 'extra' ? 'Paga em ' + dmy(hist[histKeys[0]] || '') + '.'
        : 'Pagas: ' + histText.join(', ') + (histKeys.length > 6 ? ' e mais ' + (histKeys.length - 6) + ' antes.' : '.'),
      debtPreview: n > 0 && n < 1200 ? n + (n === 1 ? ' parcela' : ' parcelas') + (v ? ', ' + brl(n * v) + ' no total' : '') : 'A última parcela não pode vir antes da primeira.',
      nameRef: this.nameRef, setName: this.field('name'), setValue: this.field('value'), setSm: this.setStart('sm'), setSy: this.setStart('sy'), setEm: this.field('em'), setEy: this.field('ey'),
      save: (e) => this.save(e), close: () => this.setState({ form: null, error: '' }), formKey: (e) => { if (e.key === 'Escape') this.setState({ form: null, error: '' }); },
      remove: () => this.put({ items: items.filter((x) => x.id !== f.id) }, { form: null })
    };
  }

  render() { return view(this.renderVals()); }
}

// Linha de gasto nas listas do mês: editar ao clicar, assinatura liga e desliga, círculo marca como paga.
const itemRow = (it) => html`
<div style="display: flex; align-items: center; border-top: 1px solid #E1E8F0; opacity: ${it.opacity}">
${it.canToggle && html`<label style="flex: 0 0 44px; height: 44px; display: flex; align-items: center; justify-content: center; cursor: pointer"><input type="checkbox" aria-label=${it.toggleLabel} checked=${it.on} onChange=${it.toggle} style="width: 20px; height: 20px; margin: 0; accent-color: #1F5EDB" /></label>`}
<button type="button" class="row" onClick=${it.edit} aria-label=${it.editLabel} style="flex: 1 1 0; min-width: 0; min-height: 56px; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 6px; border: 0; color: #10233A; font: inherit; font-size: 16px; text-align: left; cursor: pointer">
<span style="min-width: 0; display: flex; flex-direction: column; gap: 2px">
<span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">${it.name}</span>
${it.hasNote && html`<span style="font-size: 13px; line-height: 1.35; color: #4B5F76">${it.note}</span>`}
${it.payNote && html`<span style="font-size: 13px; line-height: 1.35; font-weight: 600; color: ${it.payColor}">${it.payNote}</span>`}
</span>
<span style="font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap">${it.valueText}</span>
</button>
<span style="flex: 0 0 44px; height: 44px; display: flex; align-items: center; justify-content: center">
${it.canPay ? html`<button type="button" class="q" aria-pressed=${it.paid} aria-label=${it.payLabel} onClick=${it.togglePay} style="width: 44px; height: 44px; padding: 0; border: 0; border-radius: 2px; display: flex; align-items: center; justify-content: center; cursor: pointer">
${it.paid ? html`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="10" fill="#2E7D5B"></circle><path d="M6.5 11.5 9.5 14.5 15.5 8" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path></svg>`
  : html`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="9.5" fill="none" stroke="#8496AB" stroke-width="2"></circle></svg>`}
</button>` : it.paidByBill ? html`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="9.5" fill="none" stroke="#2E7D5B" stroke-width="2"></circle><path d="M6.5 11.5 9.5 14.5 15.5 8" fill="none" stroke="#2E7D5B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path></svg>` : ''}
</span>
</div>
`;

const view = (v) => html`
<div class="wrap" style="box-sizing: border-box; max-width: 1304px; margin: 0 auto; padding: 20px 32px 64px; display: flex; flex-direction: column; gap: 32px; font-family: Archivo, 'Segoe UI', sans-serif; color: #10233A">

<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding-bottom: 16px; border-bottom: 1px solid #DCE3EA">
<div style="margin-right: auto; font-weight: 800; font-stretch: 125%; font-size: 24px; letter-spacing: -0.01em">Fôlego</div>
<div style="display: flex; gap: 4px">
<button type="button" class="q" onClick=${v.exportData} style="min-height: 48px; padding: 0 12px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer">Exportar</button>
<button type="button" class="q" onClick=${v.pickImport} style="min-height: 48px; padding: 0 12px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer">Importar</button>
<input type="file" accept=".json,application/json" ref=${v.fileRef} onChange=${v.pickFile} tabindex="-1" aria-hidden="true" aria-label="Arquivo de backup" style="display: none" />
</div>
<button type="button" class="add" onClick=${v.addAny} style="min-height: 48px; padding: 0 20px; border: 0; border-radius: 2px; background: #1F5EDB; color: #FFFFFF; font: inherit; font-size: 16px; font-weight: 700; cursor: pointer">Adicionar gasto</button>
</header>

${v.hasNotice && html`
<div role="status" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 8px 6px 16px; border-radius: 2px; background: #D3EDE0; color: #1D5A40; font-size: 15px; font-weight: 600">
<span style="min-width: 0; padding: 6px 0; overflow-wrap: anywhere">${v.notice}</span>
<button type="button" onClick=${v.closeNotice} style="min-height: 44px; padding: 0 12px; border: 0; border-radius: 2px; background: transparent; color: #1D5A40; font: inherit; font-weight: 700; cursor: pointer">Fechar</button>
</div>
`}

${v.hasExample && html`
<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 16px; padding: 6px 8px 6px 16px; border-radius: 2px; background: #EEF2F6; font-size: 15px">
<span style="padding: 6px 0">Os valores abaixo são de exemplo.</span>
<button type="button" onClick=${v.clearExample} style="min-height: 44px; padding: 0 12px; border: 0; border-radius: 2px; background: transparent; color: #17407E; font: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">Limpar e usar os meus</button>
</div>
`}

<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 28px 56px">
<section aria-live="polite" style="flex: 999 1 560px; min-width: min(100%, 300px); display: flex; flex-direction: column; gap: 14px">
<h1 class="big" style="margin: 0; max-width: 15em; font-weight: 800; font-stretch: 112%; font-size: 54px; line-height: 1.02; letter-spacing: -0.02em; text-wrap: balance; color: ${v.heroColor}">${v.headline}</h1>
<p style="margin: 0; max-width: 58ch; font-size: 18px; line-height: 1.5; color: #33475E">${v.subline}</p>
</section>
<div style="flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; flex-direction: column; gap: 8px">
<label for="renda" style="font-size: 15px; font-weight: 600">Renda base por mês</label>
<div class="money" style="display: flex; align-items: center; gap: 10px; box-sizing: border-box; height: 64px; padding: 0 16px; border-radius: 2px">
<span style="font-size: 20px; color: #4B5F76">R$</span>
<input id="renda" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value=${v.incomeText} onInput=${v.setIncome} onBlur=${v.fmtIncome} style="flex: 1 1 0; min-width: 0; height: 56px; padding: 0; border: 0; background: transparent; color: #10233A; font: inherit; font-size: 32px; font-weight: 700; font-variant-numeric: tabular-nums" />
</div>
<p style="margin: 0; font-size: 14px; line-height: 1.45; color: #4B5F76">${v.incomeNote}</p>
<button type="button" class="q" onClick=${v.addIncome} style="align-self: flex-start; min-height: 44px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">Adicionar renda extra</button>
</div>
<div style="display: flex; flex-direction: column; gap: 4px">
<label for="limite" style="font-size: 15px; font-weight: 600">Segurar quando passar de ${v.limit}% da renda base</label>
<input id="limite" type="range" min="50" max="90" step="5" value=${v.limit} onInput=${v.setLimit} style="width: 100%; height: 44px; margin: 0; accent-color: #1F5EDB" />
</div>
</div>
</div>

<section style="min-width: 0; display: flex; flex-direction: column; gap: 16px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px 24px">
<h2 style="margin: 0; font-weight: 700; font-size: 20px; line-height: 1.2">Próximos 12 meses</h2>
<div style="display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 14px; color: #33475E"><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 1px; background: ${COR.fixed}"></span>Contas fixas</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 1px; background: ${COR.sub}"></span>Assinaturas</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 1px; background: ${COR.debt}"></span>Dívidas</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 1px; background: ${COR.extra}"></span>Despesas do mês</span><span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 1px; background: ${COR.bonus}"></span>Renda extra</span></div>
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
<button type="button" class="row" onClick=${m.pick} aria-pressed=${m.selected} aria-label=${m.aria} style="position: relative; min-width: 0; padding: 10px 0; border: 0; border-radius: 2px; box-shadow: ${m.ring}; color: #10233A; font: inherit; cursor: pointer; display: flex; flex-direction: column; align-items: center">
<span style="position: relative; width: 60%; height: 200px; display: flex; flex-direction: column-reverse; gap: 2px; border-radius: 2px; overflow: hidden">
<span style="position: absolute; left: 0; right: 0; bottom: 0; height: ${m.hi}; background: ${COR.bonus}"></span>
<span style="position: absolute; left: 0; right: 0; bottom: 0; height: ${m.hb}; background: ${COR.base}"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hf}; background: ${COR.fixed}"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hs}; background: ${COR.sub}"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hd}; background: ${COR.debt}"></span>
<span style="position: relative; flex: 0 0 auto; height: ${m.hx}; background: ${COR.extra}"></span>
</span>
<span style="margin-top: 8px; font-size: 15px; line-height: 20px; font-weight: 700; font-stretch: 87.5%">${m.short}</span>
<span style="margin-top: 6px; font-size: 13px; line-height: 20px; font-stretch: 87.5%; font-variant-numeric: tabular-nums; white-space: nowrap">${m.left}</span>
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
<div class="tl" style="margin-top: 4px">
<div class="tl-left" style="padding-top: 10px; font-size: 13px; line-height: 20px; color: #4B5F76">Situação</div>
<div aria-hidden="true" style="display: grid; grid-template-columns: repeat(12, minmax(0, 1fr))">
${v.bands.map((b) => html`<div style="grid-column: ${b.col}; margin: 0 4px; padding-top: 6px; border-top: 4px solid ${b.rule}; font-size: 14px; line-height: 20px; font-weight: 700; color: ${b.fg}; white-space: nowrap">${b.label}</div>`)}
</div>
</div>
<div style="display: flex; flex-direction: column; margin-top: 20px">
${v.bonuses.map((d) => html`
<div class="tl" style="border-top: 1px solid #E1E8F0">
<button type="button" class="tl-left row" onClick=${d.edit} aria-label=${d.editLabel} style="min-width: 0; min-height: 64px; padding: 8px 10px 8px 0; border: 0; color: #10233A; font: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; justify-content: center; gap: 2px">
<span style="max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 600">${d.name}</span>
<span style="font-size: 13px; color: #4B5F76; font-variant-numeric: tabular-nums">${d.info}</span>
</button>
<div style="display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: center">
${d.visible && html`<div style="grid-column: ${d.col}; box-sizing: border-box; height: 32px; margin: 0 4px; padding: 0 8px; border-radius: 2px; background: ${d.chipBg}; color: ${d.chipFg}; font-size: 13px; line-height: 32px; font-weight: 700; text-align: right; white-space: nowrap; overflow: hidden">${d.until}</div>`}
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
${d.visible && html`<div style="grid-column: ${d.col}; box-sizing: border-box; height: 32px; margin: 0 4px; padding: 0 8px; border-radius: 2px; background: ${d.chipBg}; color: ${d.chipFg}; font-size: 13px; line-height: 32px; font-weight: 700; text-align: right; white-space: nowrap; overflow: hidden">${d.until}</div>`}
${d.hidden && html`<div style="grid-column: 1 / -1; padding: 0 10px; font-size: 14px; color: #4B5F76">${d.outside}</div>`}
</div>
</div>
`)}
</div>
</div>
</div>
<div class="mob" style="flex-direction: column; gap: 16px">
${v.hasIncome && html`<p style="margin: 0; font-size: 14px; line-height: 1.45; color: #4B5F76">Fundo cinza: renda base. Traço vermelho: limite de ${v.limit}%.</p>`}
<div style="display: flex; flex-direction: column">
${v.months.map((m) => html`
<button type="button" class="row" onClick=${m.pick} aria-pressed=${m.selected} aria-label=${m.aria} style="display: grid; grid-template-columns: 48px minmax(0, 1fr) 72px; align-items: center; gap: 10px; min-height: 56px; padding: 8px 8px 8px 12px; border: 0; border-left: 4px solid ${m.rule}; border-radius: 0 2px 2px 0; box-shadow: ${m.ring}; color: #10233A; font: inherit; text-align: left; cursor: pointer">
<span style="font-size: 15px; font-weight: 700; font-stretch: 87.5%">${m.short}</span>
<span style="min-width: 0; display: flex; flex-direction: column; gap: 4px">
<span style="position: relative; padding: 3px 0">
<span style="position: relative; display: flex; gap: 2px; height: 14px; border-radius: 2px; overflow: hidden">
<span style="position: absolute; top: 0; bottom: 0; left: 0; width: ${m.hi}; background: ${COR.bonus}"></span>
<span style="position: absolute; top: 0; bottom: 0; left: 0; width: ${m.hb}; background: ${COR.base}"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hf}; background: ${COR.fixed}"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hs}; background: ${COR.sub}"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hd}; background: ${COR.debt}"></span>
<span style="position: relative; flex: 0 0 auto; width: ${m.hx}; background: ${COR.extra}"></span>
</span>
${v.hasIncome && html`<span style="position: absolute; top: 0; bottom: 0; left: ${v.limitRow}; width: 2px; background: #A33B0B"></span>`}
</span>
<span style="font-size: 13px; line-height: 18px; color: #33475E; font-stretch: 87.5%; font-variant-numeric: tabular-nums; white-space: nowrap">${m.leftText}</span>
</span>
<span style="justify-self: end; font-size: 14px; font-weight: 700; color: ${m.fg}">${m.first ? m.status : ''}</span>
</button>
`)}
</div>
<div style="display: flex; flex-direction: column">
${v.spans.map((d) => html`
<button type="button" class="row" onClick=${d.edit} aria-label=${d.editLabel} style="display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 64px; padding: 8px; border: 0; border-top: 1px solid #E1E8F0; color: #10233A; font: inherit; text-align: left; cursor: pointer">
<span style="min-width: 0; display: flex; flex-direction: column; gap: 2px">
<span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 600">${d.name}</span>
<span style="font-size: 13px; color: #4B5F76; font-variant-numeric: tabular-nums">${d.info}</span>
</span>
${d.visible && html`<span style="flex: 0 0 auto; padding: 0 8px; border-radius: 2px; background: ${d.chipBg}; color: ${d.chipFg}; font-size: 13px; line-height: 32px; font-weight: 700; white-space: nowrap">${d.range}</span>`}
${d.hidden && html`<span style="flex: 0 1 auto; max-width: 55%; font-size: 13px; line-height: 1.35; color: #4B5F76; text-align: right">${d.outside}</span>`}
</button>
`)}
</div>
</div>
${(v.noneHere || v.hasOthers) && html`
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px">
${v.noneHere && html`<p style="margin: 0; font-size: 15px; line-height: 1.45; color: #4B5F76">${v.noneText}</p>`}
${v.hasOthers && html`<button type="button" class="q" onClick=${v.toggleOthers} style="min-height: 44px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">${v.othersLabel}</button>`}
</div>
`}
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px 16px; padding-top: 12px; border-top: 1px solid #E1E8F0">
<div style="font-size: 16px; line-height: 1.45">${v.debtSummary}</div>
<button type="button" class="q" onClick=${v.addDebt} style="min-height: 44px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">Adicionar dívida</button>
</div>
</section>

<section style="min-width: 0; padding-top: 32px; border-top: 1px solid #DCE3EA; display: flex; flex-wrap: wrap; gap: 28px 56px">
<div style="flex: 999 1 460px; min-width: min(100%, 280px); display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; align-items: center; gap: 8px">
<button type="button" aria-label="Mês anterior" onClick=${v.prev} disabled=${v.noPrev} style="width: 44px; height: 44px; padding: 0; border: 1px solid #B9C7D6; border-radius: 2px; background: #FFFFFF; color: #10233A; cursor: pointer"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4 6 9l5 5"></path></svg></button>
<h2 style="margin: 0; font-weight: 700; font-size: 20px; line-height: 1.2; flex: 0 1 auto; min-width: 9em; text-align: center">${v.selName}</h2>
<button type="button" aria-label="Próximo mês" onClick=${v.next} disabled=${v.noNext} style="width: 44px; height: 44px; padding: 0; border: 1px solid #B9C7D6; border-radius: 2px; background: #FFFFFF; color: #10233A; cursor: pointer"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 4 5 5-5 5"></path></svg></button>
</div>
<div>
<div style="font-size: 16px; color: #4B5F76">${v.selLabel}</div>
<div style="font-weight: 800; font-size: 56px; line-height: 1.05; letter-spacing: -0.02em; font-variant-numeric: tabular-nums">${v.selLeft}</div>
</div>
<div style="display: flex; flex-direction: column; gap: 8px">
<div style="position: relative; padding: 5px 0">
<div aria-hidden="true" style="position: relative; display: flex; gap: 2px; height: 22px; border-radius: 2px; overflow: hidden; background: ${COR.base}">
<div style="position: absolute; top: 0; bottom: 0; left: 0; width: ${v.sel.wi}; background: ${COR.bonus}"></div>
<div style="position: absolute; top: 0; bottom: 0; left: 0; width: ${v.sel.wb}; background: ${COR.base}"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.wf}; background: ${COR.fixed}"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.ws}; background: ${COR.sub}"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.wd}; background: ${COR.debt}"></div>
<div style="position: relative; flex: 0 0 auto; width: ${v.sel.wx}; background: ${COR.extra}"></div>
</div>
<div aria-hidden="true" style="position: absolute; top: 0; bottom: 0; left: ${v.limitLeft}; width: 3px; border-radius: 2px; background: #A33B0B"></div>
</div>
<div style="font-size: 16px; line-height: 1.45">${v.selText}</div>
</div>
</div>
<div style="flex: 1 1 340px; display: flex; flex-direction: column; justify-content: center">
${v.breakdown.map((b) => html`
<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 46px; border-bottom: 1px solid #E1E8F0; font-size: 16px; font-weight: ${b.weight}">
<span style="display: inline-flex; align-items: center; gap: 9px"><span aria-hidden="true" style="width: 12px; height: 12px; border-radius: 1px; background: ${b.color}"></span>${b.label}</span>
<span style="font-variant-numeric: tabular-nums; white-space: nowrap">${b.value}</span>
</div>
`)}
</div>
</section>

<section aria-labelledby="contas-mes" style="padding-top: 32px; border-top: 1px solid #DCE3EA; display: flex; flex-direction: column; gap: 40px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px 24px">
<div style="min-width: 0; display: flex; flex-direction: column; gap: 4px">
<h2 id="contas-mes" style="margin: 0; font-weight: 700; font-stretch: 112%; font-size: 28px; line-height: 1.15; letter-spacing: -0.01em">${v.payTitle}</h2>
<div aria-live="polite" style="font-size: 15px; line-height: 1.45; color: #4B5F76; font-variant-numeric: tabular-nums">${v.payStatus}</div>
</div>
${v.hasPayAll && html`<button type="button" class="q" onClick=${v.payAll} style="min-height: 48px; padding: 0 16px; border: 1px solid #B9C7D6; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer">Marcar todas como pagas</button>`}
</div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr)); gap: 32px 48px; align-items: start">
<section style="min-width: 0; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-direction: column; gap: 2px">
<h3 style="margin: 0; font-weight: 700; font-size: 18px; line-height: 1.2">Contas fixas</h3>
<div style="font-size: 15px; color: #4B5F76; font-variant-numeric: tabular-nums">${v.fixedTotal}</div>
</div>
${v.noFixed && html`<p style="margin: 0; padding: 8px 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Aluguel, energia, internet: o que chega todo mês.</p>`}
<div style="display: flex; flex-direction: column">${v.fixed.map(itemRow)}</div>
<button type="button" class="q" onClick=${v.addFixed} style="align-self: flex-start; min-height: 44px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">Adicionar conta fixa</button>
</section>
<section style="min-width: 0; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-direction: column; gap: 2px">
<h3 style="margin: 0; font-weight: 700; font-size: 18px; line-height: 1.2">Assinaturas</h3>
<div style="font-size: 15px; color: #4B5F76; font-variant-numeric: tabular-nums">${v.subsTotal}</div>
</div>
<p style="margin: 0; font-size: 14px; line-height: 1.45; color: #4B5F76">Desmarque uma para ver quanto sobraria sem ela.</p>
${v.noSubs && html`<p style="margin: 0; padding: 8px 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Streaming, música, academia: o que renova sozinho.</p>`}
<div style="display: flex; flex-direction: column">${v.subs.map(itemRow)}</div>
<button type="button" class="q" onClick=${v.addSub} style="align-self: flex-start; min-height: 44px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">Adicionar assinatura</button>
</section>
<section style="min-width: 0; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-direction: column; gap: 2px">
<h3 style="margin: 0; font-weight: 700; font-size: 18px; line-height: 1.2">Dívidas</h3>
<div style="font-size: 15px; color: #4B5F76; font-variant-numeric: tabular-nums">${v.debtsTotal}</div>
</div>
${v.noMonthDebts && html`<p style="margin: 0; padding: 8px 0; font-size: 15px; line-height: 1.45; color: #4B5F76">${v.noDebtsText}</p>`}
<div style="display: flex; flex-direction: column">${v.monthDebts.map(itemRow)}</div>
<button type="button" class="q" onClick=${v.addDebt} style="align-self: flex-start; min-height: 44px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">Adicionar dívida</button>
</section>
<section style="min-width: 0; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-direction: column; gap: 2px">
<h3 style="margin: 0; font-weight: 700; font-size: 18px; line-height: 1.2">Despesas do mês</h3>
<div style="font-size: 15px; color: #4B5F76; font-variant-numeric: tabular-nums">${v.extrasTotal}</div>
</div>
${v.noExtras && html`<p style="margin: 0; padding: 8px 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Nenhuma despesa avulsa neste mês.</p>`}
<div style="display: flex; flex-direction: column">${v.extras.map(itemRow)}</div>
<button type="button" class="q" onClick=${v.addExtra} style="align-self: flex-start; min-height: 44px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 2px; color: #17407E; font: inherit; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer">Adicionar despesa do mês</button>
</section>
</div>
</section>

<footer style="padding-top: 20px; border-top: 1px solid #DCE3EA; font-size: 13px; color: #4B5F76">Fôlego ${v.version}</footer>

${v.open && html`
<div style="position: fixed; inset: 0; z-index: 10; box-sizing: border-box; padding: 16px; overflow-y: auto; overscroll-behavior: contain; display: flex; background: rgba(16, 35, 58, 0.55)">
<form role="dialog" aria-modal="true" aria-label=${v.formTitle} onSubmit=${v.save} onKeyDown=${v.formKey} style="box-sizing: border-box; width: 100%; max-width: 760px; margin: auto; padding: 24px; border-radius: 2px; background: #FFFFFF; display: flex; flex-direction: column; gap: 18px">
<h2 style="margin: 0; font-weight: 700; font-size: 22px; line-height: 1.2">${v.formTitle}</h2>
${v.isNew && html`
<div role="group" aria-label="Tipo de gasto" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(140px, 100%), 1fr)); gap: 8px">
${v.kinds.map((k) => html`
<button type="button" aria-pressed=${k.on} onClick=${k.pick} style="min-height: 46px; padding: 10px 12px; border: 2px solid ${k.border}; border-radius: 2px; background: ${k.bg}; color: #10233A; font: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 3px">
<span style="font-size: 15px; font-weight: 600">${k.label}</span>
<span style="font-size: 13px; line-height: 1.35; color: #4B5F76">${k.hint}</span>
</button>
`)}
</div>
`}
${v.isNewIncome && html`
<div role="group" aria-label="Sugestões de nome" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px">
${v.names.map((k) => html`
<button type="button" aria-pressed=${k.on} onClick=${k.pick} style="min-height: 46px; padding: 0 4px; border: 2px solid ${k.border}; border-radius: 2px; background: ${k.bg}; color: #10233A; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer">${k.label}</button>
`)}
</div>
`}
<div style="display: flex; flex-wrap: wrap; gap: 18px 16px">
<div style="flex: 2 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 6px">
<label for="f-nome" style="font-size: 14px; font-weight: 600">Nome</label>
<input class="field" id="f-nome" ref=${v.nameRef} type="text" autocomplete="off" value=${v.form.name} onInput=${v.setName} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px" />
</div>
<div style="flex: 1 1 160px; min-width: 0; display: flex; flex-direction: column; gap: 6px">
<label for="f-valor" style="font-size: 14px; font-weight: 600">${v.valueLabel}</label>
<input class="field" id="f-valor" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value=${v.form.value} onInput=${v.setValue} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px" />
</div>
${v.isExtra && html`
<fieldset style="flex: 1 1 220px; margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Mês da despesa</legend>
<div style="display: flex; gap: 8px">
<select class="field" aria-label="Mês da despesa: mês" value=${v.form.sm} onChange=${v.setSm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input class="field" aria-label="Mês da despesa: ano" type="number" min="2000" max="2100" value=${v.form.sy} onInput=${v.setSy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
`}
</div>
${v.isDebt && html`
<div style="display: flex; flex-direction: column; gap: 16px">
<div style="display: flex; flex-wrap: wrap; gap: 16px">
<fieldset style="flex: 1 1 240px; margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Primeira parcela</legend>
<div style="display: flex; gap: 8px">
<select class="field" aria-label="Primeira parcela: mês" value=${v.form.sm} onChange=${v.setSm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input class="field" aria-label="Primeira parcela: ano" type="number" min="2000" max="2100" value=${v.form.sy} onInput=${v.setSy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
<fieldset style="flex: 1 1 240px; margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Última parcela</legend>
<div style="display: flex; gap: 8px">
<select class="field" aria-label="Última parcela: mês" value=${v.form.em} onChange=${v.setEm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input class="field" aria-label="Última parcela: ano" type="number" min="2000" max="2100" value=${v.form.ey} onInput=${v.setEy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
</div>
<div aria-live="polite" style="font-size: 15px; font-weight: 600; color: #6B2A08">${v.debtPreview}</div>
</div>
`}
${v.isIncome && html`
<div style="display: flex; flex-direction: column; gap: 16px">
<div style="display: flex; flex-wrap: wrap; gap: 16px">
<fieldset style="flex: 1 1 240px; margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Primeiro mês</legend>
<div style="display: flex; gap: 8px">
<select class="field" aria-label="Primeiro mês: mês" value=${v.form.sm} onChange=${v.setSm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input class="field" aria-label="Primeiro mês: ano" type="number" min="2000" max="2100" value=${v.form.sy} onInput=${v.setSy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
<fieldset style="flex: 1 1 240px; margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600">Último mês</legend>
<div style="display: flex; gap: 8px">
<select class="field" aria-label="Último mês: mês" value=${v.form.em} onChange=${v.setEm} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 1 1 0; min-width: 0; padding: 0 8px"><option value="0">janeiro</option><option value="1">fevereiro</option><option value="2">março</option><option value="3">abril</option><option value="4">maio</option><option value="5">junho</option><option value="6">julho</option><option value="7">agosto</option><option value="8">setembro</option><option value="9">outubro</option><option value="10">novembro</option><option value="11">dezembro</option></select>
<input class="field" aria-label="Último mês: ano" type="number" min="2000" max="2100" value=${v.form.ey} onInput=${v.setEy} style="box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 2px; background: #FFFFFF; color: #10233A; font: inherit; font-size: 16px; flex: 0 0 88px; width: 88px" />
</div>
</fieldset>
</div>
<div aria-live="polite" style="font-size: 15px; font-weight: 600; color: #0E4A3D">${v.incomePreview}</div>
</div>
`}
${v.isExtra && v.hasBillOpts && html`
<fieldset style="margin: 0; padding: 0; border: 0; min-width: 0">
<legend style="padding: 0; margin-bottom: 4px; font-size: 14px; font-weight: 600">Se for fatura de cartão, o que ela já inclui?</legend>
<p style="margin: 0 0 8px; font-size: 13px; line-height: 1.4; color: #4B5F76">Opcional. Marque o que já está cadastrado, para não contar duas vezes.</p>
${v.hasBillTabs && html`
<div role="group" aria-label="Tipo de gasto na fatura" style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px">
${v.billTabs.map((t) => html`
<button type="button" aria-pressed=${t.on} onClick=${t.pick} style="min-height: 44px; padding: 0 12px; border: 2px solid ${t.border}; border-radius: 2px; background: ${t.bg}; color: #10233A; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer">${t.label}</button>
`)}
</div>
`}
<div style="display: flex; flex-direction: column; max-height: 232px; overflow-y: auto; border-top: 1px solid #E1E8F0">
${v.billOpts.map((o) => html`
<label style="display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 4px; border-bottom: 1px solid #E1E8F0; cursor: pointer">
<input type="checkbox" checked=${o.on} onChange=${o.toggle} style="flex: 0 0 auto; width: 20px; height: 20px; margin: 0; accent-color: #1F5EDB" />
<span style="flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px">${o.name}</span>
<span style="font-size: 15px; font-variant-numeric: tabular-nums; white-space: nowrap">${o.valueText}</span>
</label>
`)}
</div>
<div aria-live="polite" style="margin-top: 8px; font-size: 15px; font-weight: 600; color: #10233A">${v.billPreview}</div>
</fieldset>
`}
${v.hasPaidHist && html`<div style="font-size: 14px; line-height: 1.45; color: #1D5A40">${v.paidHist}</div>`}
${v.hasError && html`<div role="alert" style="font-size: 15px; font-weight: 600; color: #A33B0B">${v.error}</div>`}
<div style="display: flex; flex-wrap: wrap; gap: 10px">
<button type="submit" style="flex: 1 1 140px; max-width: 260px; min-height: 48px; border: 0; border-radius: 2px; background: #1F5EDB; color: #FFFFFF; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">Salvar</button>
<button type="button" onClick=${v.close} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 2px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px">Cancelar</button>
${v.isEdit && html`<button type="button" onClick=${v.remove} style="margin-left: auto; min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 2px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px; color: #A33B0B">Excluir</button>`}
</div>
</form>
</div>
`}

${v.importing && html`
<div style="position: fixed; inset: 0; z-index: 10; box-sizing: border-box; padding: 16px; overflow-y: auto; overscroll-behavior: contain; display: flex; background: rgba(16, 35, 58, 0.55)">
<div role="dialog" aria-modal="true" aria-label="Substituir os dados deste aparelho?" onKeyDown=${v.importKey} style="box-sizing: border-box; width: 100%; max-width: 480px; margin: auto; padding: 24px; border-radius: 2px; background: #FFFFFF; display: flex; flex-direction: column; gap: 16px">
<h2 style="margin: 0; font-weight: 700; font-size: 22px; line-height: 1.2">Substituir os dados deste aparelho?</h2>
<div style="display: flex; flex-direction: column; gap: 10px; font-size: 16px; line-height: 1.45">
<div><strong>No arquivo:</strong> <span>${v.fileInfo}</span></div>
<div><strong>Aqui:</strong> <span>${v.hereInfo}</span></div>
</div>
${v.hasImportWarn && html`<div role="alert" style="font-size: 15px; line-height: 1.45; font-weight: 600; color: #A33B0B">${v.importWarn}</div>`}
<p style="margin: 0; font-size: 15px; line-height: 1.45; color: #4B5F76">Tudo o que está aqui sai e entra o que está no arquivo.</p>
<div style="display: flex; flex-wrap: wrap; gap: 10px">
<button type="button" onClick=${v.applyImport} style="flex: 1 1 140px; min-height: 48px; border: 0; border-radius: 2px; background: #1F5EDB; color: #FFFFFF; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer">Substituir</button>
<button type="button" onClick=${v.cancelImport} style="min-height: 44px; padding: 0 14px; border: 1px solid #B9C7D6; border-radius: 2px; background: #FFFFFF; color: #17407E; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; min-height: 48px">Cancelar</button>
</div>
</div>
</div>
`}
</div>
`;

render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
