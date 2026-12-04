import { Briefcase, Eye, EyeOff, Layers, User, Users } from 'lucide-react'
import { CTX_TABS } from '../data'
import { NotificationsBell } from './NotificationsBell'
const CONTEXT_ICONS = {'Все': Layers,'Личные': User,'Семья': Users,'Бизнес': Briefcase} as const
export function AppHeader({ctx,setCtx,show,toggleShow}:{ctx:string;setCtx:(v:string)=>void;show:boolean;toggleShow:()=>void}){
 return <header className="lime-header"><div className="lime-header-top"><div><p>Личный финансовый кабинет</p><h1>MoneyCRM</h1></div><div className="lime-header-actions"><button className="lime-header-button" aria-label={show?'Скрыть суммы':'Показать суммы'} onClick={toggleShow}>{show?<Eye size={20}/>:<EyeOff size={20}/>}</button><NotificationsBell/></div></div><div className="lime-context">{CTX_TABS.map(c=>{const Icon=CONTEXT_ICONS[c as keyof typeof CONTEXT_ICONS]||Layers;return <button key={c} className={ctx===c?'active':''} aria-pressed={ctx===c} onClick={()=>setCtx(c)}><Icon size={15}/>{c==='Все'?'Все деньги':c}</button>})}</div></header>
}
