import { FolderKanban, House, SlidersHorizontal, Target, WalletCards } from 'lucide-react'
const ITEMS=[{icon:House,label:'Главная',id:'overview'},{icon:WalletCards,label:'Счета',id:'money'},{icon:FolderKanban,label:'Проекты',id:'projects'},{icon:Target,label:'Цели',id:'goals'},{icon:SlidersHorizontal,label:'Ещё',id:'settings'}]
export function BottomNav({nav,setNav}:{nav:string;setNav:(v:string)=>void}){
 return <nav className="lime-nav" aria-label="Основное меню">{ITEMS.map(({icon:Icon,label,id})=><button key={id} className={nav===id?'active':''} aria-current={nav===id?'page':undefined} onClick={()=>{setNav(id);window.scrollTo({top:0,behavior:'auto'})}}><Icon size={23} strokeWidth={1.8}/><span>{label}</span></button>)}</nav>
}
