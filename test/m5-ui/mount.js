(() => {
  const fx = window.fixture
  const {params,text,lang} = fx
  const h = React.createElement
  const root = ReactDOM.createRoot(document.querySelector('#root'))
  const slots = new Map(), effects = [], listeners = new Set(), reset = new Set(), missing = new Set()
  const dictionaries = {}
  const sessions = new Map([['session-a',{}],['session-b',{}],['child',{}]])
  let version = 0, screen = params.get('screen') || 'main'
  const refresh = () => {version++;for(const fn of listeners)fn()}
  const subscribe = fn => {listeners.add(fn);return () => listeners.delete(fn)}
  const select = next => {screen=next;refresh()}
  function t(key, args={}) {
    const value = dictionaries[lang]?.[key]
    if (value === undefined) missing.add(key)
    return (value ?? key).replace(/\{(\w+)\}/g, (_,k)=>String(args[k] ?? '{'+k+'}'))
  }
  const ctx = {
    connection:{rpc:{call:fx.call}},
    locale:{bind:()=>t, getLocale:()=>({active:lang}), register(ns,l,dictionary) {
      if(typeof l === 'object') Object.assign(dictionaries,l)
      else dictionaries[l]=dictionary
      return ()=>{}
    }},
    slots:{
      register(options,component) {
        const name=options.name
        if(slots.has(name)) throw Error('Duplicate fixture registration '+name)
        slots.set(name,{options,component,injections:new Map()})
        refresh()
        return ()=>{slots.delete(name);refresh()}
      },
      inject(name,fn) {
        const off=fn()
        let active=true
        const cleanup=()=>{if(active){active=false;off?.()}}
        effects.push(cleanup)
        return cleanup
      }
    },
    layout:params.has('noLayout') ? undefined : {selectPanel:()=>select('main')},
    sessions:{ binding:id=>sessions.get(id), subagentAddress:id=>id==='child'?{mode:'continuable'}:undefined },
    modelDirectories:{directoryFor:fx.directoryFor},uiResponsive:{},
    effect(fn) {const off=fn(); if(typeof off==='function')effects.push(off);return off},
    inject(keys,fn) {if(keys.every(key=>!!ctx[key]))fn(ctx)},
    on(kind,fn) {if(kind==='connection/reset')reset.add(fn); return ()=>reset.delete(fn)},
  }
  function slot(name,owners={},session) {
    const desc=slots.get(name)
    if(!desc)return null
    if(!desc.injections.has(session))desc.injections.set(session,desc.options.inject?.(session)??{})
    return h(desc.component,{key:name,t,renderFactorySlot:factory, ...desc.injections.get(session),...owners})
  }
  const provider = { provider:'go-chat', declared:true, displayName:'OpenCode Go', active:true, settingsNs:'llm-pi-ai' }
  function nativePage() {
    return h('div',null,h('h3',null,text('模拟原生模型设置','Fixture model settings')),
      slot('settings.models.provider-card',{provider,configured:true,keyConfigured:true}),
      slot('settings.models.footer'))
  }
  function factory(name,options) {
    if(name==='settings.section.view' && options.id==='models') return nativePage()
    return null
  }
  // The rc.4 renderer binds useSessions(selector) to the list. Keep this
  // occupant mounted across updates and commit the projection separately.
  let snapshot = { list: {byId:{}}, values:{} }
  const costs = new Set()
  const follow = fn => { costs.add(fn); return () => costs.delete(fn) }
  const props = {
    sessionId:'session-a',
    useProjection(key) {
      return React.useSyncExternalStore(follow, () => snapshot.values[key])
    },
    useSessions(select) {
      if (typeof select !== 'function') throw Error('Missing rc.4 useSessions selector')
      return select(React.useSyncExternalStore(follow, () => snapshot.list))
    },
  }
  fx.project = (turns, child) => {
    const byId = { 'session-a': {id:'session-a'} }
    const values = {}
    if (turns) {
      values.modelsHelperTurns = { turns }
      values.modelsHelperUsage = { totals:Object.assign({}, ...Object.values(turns)) }
    }
    if (child) byId.child = {id:'child', parentId:'session-a', projectionValues:{ modelsHelperUsage:{totals:child} }}
    snapshot = { list:{ byId }, values }
    for (const fn of costs) fn()
  }
  function Costs() {
    return h('div',{ id:'fixture-costs' },
      slot('conversation.session.header.utilities',props,props.sessionId),
      ...[1,2].map(turn => h('div',{key:turn, id:'turn-'+turn},
        slot('conversation.chat.turnTail',{...props,turn:{turn}},props.sessionId))))
  }
  function Picker() {
    const [pane,setPane]=React.useState(null)
    const [message,reportFailure]=React.useState('')
    const [sessionId,setSession]=React.useState('session-a')
    const controller=fx.directoryFor(sessionId)
    const state=React.useSyncExternalStore(controller.store.subscribe,controller.store.getSnapshot)
    const controls={locked:params.has('locked'),sessionId,reportFailure,dismiss:()=>setPane(null),
      useMobile:()=>params.has('mobile')}
    // ModelSelect.show() opens the list directly when there is no current
    // choice. Extension options exist only on the root menu.
    const ready = state.groups.some(g => g.id === state.current?.provider &&
      g.models.some(m => m.id === state.current.model))
    function body() {
      if (pane === 'models') return h('button',{id:'fixture-first',onClick:async () => {
        await controller.select({provider:'go-chat',model:'orion-v2',reasoningEffort:'low'})
        setPane(null)
      }},'Orion V2')
      if (pane === 'root') return [
        h('button',{type:'button',key:'native',id:'fixture-native',onClick:()=>setPane('models')},text('原生模型（测试）','Native model (fixture)')),
        h('button',{type:'button',key:'team',id:'fixture-team'},text('团队（测试）','Team (fixture)')),
        slot('conversation.input.model.options',{...controls,openPane:setPane},sessionId),
      ]
      if (pane?.key !== slots.get('conversation.input.model.pane')?.options.key) throw Error('Unknown detail pane')
      return slot('conversation.input.model.pane',controls,sessionId)
    }
    return h('div',null,
      h('select',{id:'fixture-session','aria-label':text('模拟会话','Fixture session'),value:sessionId,
        onChange:e=>{ setPane(null);setSession(e.target.value) }},
        ...Array.from(sessions.keys(),id=>h('option',{key:id,value:id},id))),
      h('button',{id:'fixture-trigger',onClick:()=>setPane(pane?null:ready?'root':'models')},
        state.current ? [state.current.provider,state.current.model,state.current.reasoningEffort].join(' · ') : '—'),
      pane && h('div',{id:'fixture-picker',onKeyDown:e=>{
        if(['Tab','Escape'].includes(e.key)){e.preventDefault();setPane(e.key==='Escape' && pane?.key ? 'root' : null)}
      }}, body()),
      message && h('p',{role:'alert'},message))
  }
  function content() {
    if(screen==='picker') return h(Picker)
    if(screen==='native') return nativePage()
    if(screen==='settings') return slot('settings.section',{close:()=>select('main')})
    if(screen==='sidebar') return h('button',{type:'button',onClick:()=>select('main')},
      slot('sidebar.panellist',{size:20}),slots.get('sidebar.panellist')?.options.label?.())
    return slot('main') ?? h('p',null,text('缺少 main，请先构建插件。','Missing main. Build the plugin first.'))
  }
  function Shell() {
    React.useSyncExternalStore(subscribe,()=>version)
    return h(React.Fragment,null,
      params.has('costs') && h(Costs),
      params.has('nav') && h('div',{id:'fixture-nav'},
        ...[['main',text('主面板','Main')],['settings',text('独立设置','Separate settings')],['picker',text('选模','Picker')],['native',text('原生','Native')]].map(([key,label])=>
          h('button',{type:'button',key,onClick:()=>select(key)},label))),
      content())
  }
  Object.assign(fx, {slots,missing,select,reset:()=>{for(const fn of reset)fn()},unload(){
    root.unmount()
    for(const off of effects.reverse())off()
    reset.clear()
  }})
  fx.plugin.apply(ctx)
  root.render(h(Shell))
})()
