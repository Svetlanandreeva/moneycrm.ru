import { useEffect, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, ChevronRight, CreditCard, PieChart, ShieldCheck, WalletCards } from 'lucide-react'
import { CashCalendarCard } from './CashCalendarCard'
import { FamilyAccessCard } from './FamilyAccessCard'
import { PlannedReceiptsCard } from './PlannedReceiptsCard'
import { RecurringPaymentsCard } from './RecurringPaymentsCard'
import { TransactionsList } from './TransactionsList'
import { formatMoneyMinor, getFinanceSnapshot, type FinanceContext, type FinanceSnapshot, type MoneyAccount } from '../lib/moneycrm'
import { listRecurringPayments, type RecurringPayment } from '../lib/recurringPayments'
import { isSupabaseConfigured } from '../lib/supabase'

function dateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
}
function amounts(rows: {currency: string; amount: number}[], show: boolean) {
  if (!show) return '••••'
  const totals = new Map<string, number>()
  for (const row of rows) totals.set(row.currency,(totals.get(row.currency) || 0)+row.amount)
  return Array.from(totals, ([currency, amount]) => formatMoneyMinor(amount,currency)).join(' · ') || '0 ₽'
}
function accountAmounts(rows: MoneyAccount[], show: boolean) {
  return amounts(rows.map(a => ({currency:a.currency,amount:a.balance_minor})),show)
}
export function OverviewScreen({show,onToggleShow,ctx,onNavigate}: {show:boolean;onToggleShow:()=>void;ctx:FinanceContext;onNavigate:(v:string)=>void}) {
  const [snapshot,setSnapshot]=useState<FinanceSnapshot|null>(null)
  const [accounts,setAccounts]=useState<MoneyAccount[]|null>(null)
  const [payments,setPayments]=useState<RecurringPayment[]|null>(null)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState(false)
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    let active=true
    setLoading(true);setError(false)
    if(!isSupabaseConfigured){setLoading(false);return}
    void Promise.allSettled([getFinanceSnapshot(ctx),listRecurringPayments(ctx)]).then(([s,p])=>{
      if(!active)return
      setSnapshot(s.status==='fulfilled'?s.value:null)
      setAccounts(p.status==='fulfilled'?p.value.accounts:null)
      setPayments(p.status==='fulfilled'?p.value.payments:null)
      setError(s.status==='rejected'||p.status==='rejected');setLoading(false)
    })
    return()=>{active=false}
  },[ctx,revision])
  const money=(v:number|undefined)=>!show?'•••• ₽':loading?'…':v==null?'Нет данных':formatMoneyMinor(v)
  const bank=accounts?.filter(a=>a.account_type==='bank'||a.account_type==='business'||a.account_type==='savings')
  const cash=accounts?.filter(a=>a.account_type==='cash')
  const recurring=payments?.filter(p=>p.recurrence!=='one_time')
  const end=new Date();end.setDate(end.getDate()+30)
  const upcoming=payments?.filter(p=>p.next_due_date<=dateKey(end))
  const overdue=upcoming?.filter(p=>p.next_due_date<dateKey(new Date())).length||0
  const paymentTotal=upcoming?.map(p=>({currency:p.currency,amount:p.amount_minor}))
  const monthly=recurring?.map(p=>({currency:p.currency,amount:Math.round(p.amount_minor / Math.max(1,p.interval_count) * ({weekly:52/12,monthly:1,quarterly:1/3,yearly:1/12,one_time:0}[p.recurrence]))}))
  const month=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric'}).format(new Date())
  const jump=(id:string)=>document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'})
  const rows=[
    {label:'Банковские счета',detail:bank?bank.length+' · счета и накопления':'Счета и накопления',value:loading?'…':bank?accountAmounts(bank,show):'Нет данных',icon:CreditCard,action:()=>onNavigate('money')},
    {label:'Наличные',detail:cash?cash.length+' · кошельки':'Кошельки',value:loading?'…':cash?accountAmounts(cash,show):'Нет данных',icon:WalletCards,action:()=>onNavigate('money')},
    {label:'Доход',detail:'Текущий месяц',value:money(snapshot?.monthlyIncomeMinor),icon:ArrowDownRight,action:()=>jump('lime-transactions')},
    {label:'Постоянные расходы',detail:'В среднем за месяц',value:loading?'…':monthly?amounts(monthly,show):'Нет данных',icon:ArrowUpRight,action:()=>jump('lime-payments')}
  ]
  const expense=snapshot?.monthlyExpenseMinor ?? 0
  const income=Math.max(0,snapshot?.monthlyCashInMinor ?? 0)
  const percentage=income+expense>0?Math.round(expense/(income+expense)*100):0
  return <div className="lime-overview">
    <div className="lime-welcome"><div className="lime-avatar"><WalletCards size={26}/></div><div className="lime-greeting"><div><strong>Мои финансы</strong><small>{loading?'Обновляем данные…':snapshot?snapshot.accountCount+' · активные счета':'Личный финансовый кабинет'}</small></div><button onClick={onToggleShow} aria-label={show?'Скрыть суммы':'Показать суммы'}>{show?'•••':'Показать'}</button></div></div>
    {error&&<div className="lime-error" role="status">Не все данные удалось загрузить. <button onClick={()=>setRevision(v=>v+1)}>Повторить</button></div>}
    <div className="lime-dashboard">
      <section className="lime-card lime-summary">
        <div className="lime-card-head"><BarChart3 size={27}/><div><h2>Финансовая сводка</h2><p>{month}</p></div><button className="lime-circle-button" onClick={()=>onNavigate('money')} aria-label="Открыть счета"><ArrowUpRight size={20}/></button></div>
        <div className="lime-total"><small>Всего на счетах</small><strong>{money(snapshot?.totalBalanceMinor)}</strong><span>Свободно после средств клиентов: {money(snapshot?.freeBalanceMinor)}</span></div>
        <div className="lime-rows">{rows.map(({label,detail,value,icon:Icon,action})=><button className="lime-summary-row" key={label} onClick={action}><span className="lime-row-icon"><Icon size={22}/></span><span className="lime-row-copy"><strong>{label}</strong><small>{detail}</small></span><span className="lime-row-value">{value}</span><ChevronRight size={16}/></button>)}</div>
      </section>
      <div className="lime-side">
        <section className="lime-card lime-expenses"><div className="lime-card-head"><PieChart size={24}/><div><h2>Статистика расходов</h2><p>Текущий месяц</p></div></div>
          <div className="lime-gauge"><svg viewBox="0 0 220 145" aria-hidden="true">{Array.from({length:42},(_,i)=>{const a=(155+i*230/41)*Math.PI/180;return <line key={i} x1={110+87*Math.cos(a)} y1={102+87*Math.sin(a)} x2={110+99*Math.cos(a)} y2={102+99*Math.sin(a)} stroke={show&&snapshot&&i<Math.round(percentage*42/100)?'#5865ee':'#e0e5f7'} strokeWidth={3} strokeLinecap="round"/>})}</svg><div><strong>{money(snapshot?.monthlyExpenseMinor)}</strong><small>Расходы</small></div></div>
          <div className="lime-chart-label"><span>Доля расходов в обороте</span><strong>{loading||!snapshot||!show?'—':percentage+'%'}</strong></div>
        </section>
        <button className="lime-card lime-payment" onClick={()=>jump('lime-payments')}><div className="lime-payment-top"><span className="lime-row-icon"><CalendarDays size={23}/></span><ArrowUpRight size={22}/></div><h2>Ближайшие платежи</h2><strong>{loading?'…':paymentTotal?amounts(paymentTotal,show):'Нет данных'}</strong><p>{upcoming?upcoming.length+' · следующие 30 дней и просроченные':'Календарь платежей'}{overdue?' · просрочено '+overdue:''}</p></button>
      </div>
    </div>
    {snapshot&&<section className="lime-card lime-reserve"><ShieldCheck size={24}/><div><small>Средства клиентов до приёмки</small><strong>{money(snapshot.restrictedProjectMinor)}</strong></div><div><small>К получению по проектам</small><strong>{money(snapshot.outstandingProjectMinor)}</strong></div><button className="lime-circle-button" onClick={()=>onNavigate('projects')} aria-label="Проекты"><ArrowUpRight size={18}/></button></section>}
    <div className="lime-details">
      {ctx==='Семья'&&<FamilyAccessCard show={show}/>}
      <div id="lime-payments"><RecurringPaymentsCard ctx={ctx} show={show} onChange={()=>setRevision(v=>v+1)}/></div>
      <PlannedReceiptsCard ctx={ctx} show={show}/>
      <CashCalendarCard ctx={ctx} show={show} startingBalanceMinor={snapshot?.freeBalanceMinor ?? 0}/>
      <div id="lime-transactions"><TransactionsList show={show} ctx={ctx}/></div>
    </div>
  </div>
}
