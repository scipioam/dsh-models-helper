(() => {
  const params = new URLSearchParams(location.search)
  const lang = params.get('lang') === 'en' ? 'en' : 'zh'
  const text = (zh, en) => lang === 'zh' ? zh : en
  document.documentElement.lang = lang
  document.documentElement.dataset.theme = params.get('theme') === 'dark' ? 'dark' : 'light'
  const width = Number(params.get('width'))
  if (width > 0) document.querySelector('#root').style.maxWidth = width + 'px'
  const now = '2026-12-23T09:30:00.000Z'
  const storageKey = 'offline-dmh-m5-ui-prefs-v1'
  const account = params.get('access') !== 'public'
  const storage = {
    get() { try { return JSON.parse(localStorage.getItem(storageKey)) } catch { return null } },
    set(p) { try { localStorage.setItem(storageKey, JSON.stringify(p)) } catch {} },
    clear() { try { localStorage.removeItem(storageKey) } catch {} },
  }
  if (params.has('reset')) storage.clear()
  const prefs = storage.get() ?? { version: 1, enhanced: false, favorites: [], recent: [], hidden: [] }
  if (params.has('enhanced')) prefs.enhanced = params.get('enhanced') === '1'
  const longId = 'northstar/reasoner-' + 'long-id-'.repeat(38) + 'latest'
  const model = (id, name, input, output, configured = true, extra = {}) => ({
    modelId: id, name, configured, vendor: 'Northstar', family: 'Orion', tools: true, eligibility: 'eligible',
    reasoning: true, reasoningEfforts: ['low','high'], version: '2026-12-20', input: ['text','image'],
    canonicalId: 'northstar/' + id, firstSeen: now, deleted: false, pending: false,
    provenance: { name: 'source' }, quote: input === null ? undefined : { input, output },
    quoteStatus: input === null ? 'missing' : input === 0 ? 'free' : 'quoted', unit: 'USD/1M', ...extra,
  })
  const rows = {
    'go-chat': [
      model('orion-v2', 'Orion V2', .2, .8),
      model('nebula', 'Nebula', null, null),
      model(longId, longId, .1, .25),
      model('public-only', 'Public Only', .15, 1, false),
      model('nova-fast', 'Nova Fast', .11, .7, false),
      model('nova-pro', 'Nova Pro', .22, 1.2, false),
      model('nova-lite', 'Nova Lite', .02, .05, false),
      model('multi-route', 'Multi Route', .3, .45, false),
      model('unavailable', 'Tools unavailable', .1, .3, false, { eligibility: 'tools-unsupported', tools: false }),
      model('ignored', 'Ignored', .6, .9, false, { ignored: true }),
      ...Array.from({ length: Number(params.get('large')) || 0 }, (_, i) => model('demo-' + i, 'Demo ' + i, 1, 1, false)),
    ],
    'go-messages': [model('mercury', 'Mercury', 1.1, 3.1), model('mars', 'Mars', 1, 3), model('multi-route', 'Multi Route', .3, .45, false)],
    'go-responses': [model('atlas', 'Atlas', 0, 0), model('atlas-plus', 'Atlas Plus', 1, 4, false)],
    'go-gemini': [model('quasar', 'Quasar', .12, .32), model('quasar-pro', 'Quasar Pro', .18, .6, false)],
    'portal-chat': [model('orion-v2', 'Orion V2', .5, 2), model('nebula', 'Nebula', .13, .26), model('nova-fast', 'Nova Fast', .9, 2.6, false)],
  }
  const member = (routeId, api) => ({ routeId, api, configured: true, models: [],
    source: routeId === 'portal-chat' ? { kind: 'openrouter' } : {kind:'models-dev',provider:'opencode-go'} })
  const view = { revision: 1, llmRevision: 2, enabled: false, intervalHours: 24, migrated: true, suggestions: [], legacy: [], groups: [
    { groupId: 'go-id', scopeId: 'scope-1', name: 'OpenCode Go', confirmed: true, go: true, access: account ? 'go-account' : 'go-public',
      members: [member('go-chat','openai-completions'),member('go-messages','anthropic-messages'),member('go-responses','openai-responses'),member('go-gemini','google-generative-ai')],
      policy: { mode: 'maintain' }, ignores: [{ routeId:'go-chat', kind:'model', value:'ignored' }], lastSuccess: now, nextAttempt: '2026-12-24T09:30:00.000Z' },
    { groupId: 'portal-id', scopeId: 'scope-2', name: 'OpenRouter', confirmed: true, go: false, access: 'binding',
      members: [member('portal-chat','openai-completions')], policy: { mode: 'manual' }, ignores: [], lastSuccess: now },
  ] }
  if (params.has('empty')) view.groups = []
  if (params.has('readonly') && view.groups.length) view.groups[1].members[0].readOnly = 'configuration'
  const members = () => view.groups.flatMap(g => g.members)
  const groupOf = route => view.groups.find(g => g.members.some(m => m.routeId === route))
  const memberOf = route => members().find(m => m.routeId === route)
  const refresh = () => {
    for (const m of members()) m.models = rows[m.routeId].filter(r => r.configured)
      .map(r => ({ routeId: m.routeId, modelId: r.modelId, name: r.name, canonicalId: r.canonicalId }))
  }
  refresh()
  function catalog(routeId, access = groupOf(routeId).access) {
    const m = memberOf(routeId)
    const offline = params.has('offline') && routeId === 'go-chat'
    const items = rows[routeId].filter(r => r.modelId !== 'public-only' || access === 'go-public')
    return { sourceScope: access + '-' + routeId, routeId, provider: groupOf(routeId).name, endpoint:'offline.invalid', access,
      source:m.source, attemptedAt:now, validatedAt:now, fetchedAt:now, online:!offline, complete:!offline,
      ...(offline ? { reason:'offline' } : {}),
      models: items.map(r => ({ ...r, api:m.api, routeId })),
    }
  }
  const locked = new Map(), log = [], changed = new Set(), batchHistory = []
  let sequence = 0, checked = false
  function status() {
    const routes = members().map(m => {
      const binding = { route:m.routeId, source:m.source, template:groupOf(m.routeId).go ? 'opencode-go' : 'openrouter',
        baseURL:'https://offline.invalid', api:m.api, autoIncludeNew:false, lastSync:now, locked:locked.get(m.routeId) ?? [] }
      return { id:m.routeId, displayName:m.routeId, declared:true, configured:true, modelCount:m.models.length, bound:true, binding }
    })
    return { routes, bindings: routes.map(r=>r.binding), template:{ version:'fixture' },
      cache:{ modelsDev:{ fetchedAt:now, checkedAt:now }, openrouter:{} }, llmRevision:view.llmRevision }
  }
  function diff(scope, local = false) {
    const results = members().filter(m => (!scope.route || scope.route === m.routeId) && (!scope.groupId || scope.groupId === groupOf(m.routeId).groupId)).map(m => {
      const route = m.routeId
      const {models, ...info} = catalog(route)
      const draft = {
        planId: local ? undefined : 'plan-' + ++sequence, scope, catalog:info, route, api:m.api, source:m.source,
        revision:view.llmRevision, policyRevision:view.revision, template:'opencode-go', baseURL:'https://offline.invalid',
        online:info.online, fetchedAt:now, added:[], candidates:[], updates:[], conflicts:[], removed:[], priceChanges:[],
        locked:locked.get(route) ?? [],
      }
      if (!info.online) return { ...draft, planId:undefined, error:'offline', errorCode:'models-helper/source-failed' }
      if (scope.discover) {
        draft.candidates = models.filter(r=>!r.configured && !r.ignored && r.tools && (!scope.modelId || scope.modelId===r.modelId))
          .map(r=>({ id:r.modelId, kind:'candidate', defaultChecked:false, tools:true, quickAdd:r.modelId !== 'multi-route',
            requiresRouteChoice:r.modelId === 'multi-route', fields:[{field:'name', new:r.name, provenance:'source'}] }))
      } else if (route === 'go-chat' && (checked || !local || params.has('pending'))) {
        function propose(id, conflict) {
          if (scope.modelId && scope.modelId !== id || changed.has(id) ||
              groupOf(route).ignores.some(r => r.routeId === route && [id,'change-'+id].includes(r.value))) return
          const kind = conflict ? 'conflict' : 'update'
          draft[conflict ? 'conflicts' : 'updates'].push({id,kind,changeId:'change-'+id,defaultChecked:!conflict,
            fields:[{ field:'contextWindow', baseline:65536, old:conflict?82000:65536, new:131072, provenance:'source' }]})
        }
        propose('orion-v2',false)
        propose('nebula',true)
        if (!scope.modelId && models.some(r => r.modelId === 'nova-fast' && !r.configured)) {
          draft.added.push({ id:'nova-fast', kind:'added', defaultChecked:false, tools:true,
            fields:[{field:'name', new:'Nova Fast', provenance:'source'}] })
        }
      } else if (route === 'go-messages' && !scope.modelId && (checked || !local) &&
          models.some(r => r.modelId === 'mercury' && r.configured)) {
        draft.removed.push({ id:'mercury', kind:'removed', defaultChecked:false, fields:[] })
      }
      return draft
    })
    return {results}
  }
  const controls = []
  const current = Object.create(null)
  function directoryFor(session) {
    if (!current[session]) {
      const listeners = new Set()
      const initial = params.has('unselected') ? null : {provider:'go-chat',model:'orion-v2',reasoningEffort:'low'}
      let snapshot = { current:session === 'session-b' ? {provider:'go-chat',model:'gone'} : initial,
        pending:null, status:'ready', failures:[] }
      const emit = patch => {
        snapshot = {...snapshot,...patch}
        for (const fn of listeners) fn()
      }
      const reload = () => emit({ groups: members().map(m=>({ id:m.routeId, name:m.routeId,
        models:m.models.map(r=>({ id:r.modelId, name:r.name, reasoning:{ defaultEffort:'low', efforts:[{id:'low',name:'Low'},{id:'high',name:'High'}] } }))
      })) })
      reload()
      controls.push(reload)
      current[session] = { store:{ getSnapshot:()=>snapshot, subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)} },
        async load(){ reload(); return snapshot },
        async select(choice){
          record('session.select', {session, choice})
          if(params.has('reject')) return {ok:false,error:{code:'session/writer-held'}}
          emit({current:choice})
          return {ok:true}
        },
      }
    }
    return current[session]
  }
  function apply(plans) {
    const batchId = 'batch-' + ++sequence
    const items = []
    const results = plans.map(plan => {
      let count = 0
      for (const selection of plan.selection) {
        const row = rows[plan.route].find(r => r.modelId === selection.id)
        if (!row) continue
        if (selection.mode==='add' || selection.mode==='remove') {
          const next = selection.mode === 'add'
          if (row.configured === next) continue
          row.configured = next
        } else changed.add(row.modelId)
        items.push({ routeId:plan.route, modelId:row.modelId, field:selection.mode==='update'?'contextWindow':selection.mode, status:'applied' })
        count++
      }
      return {route:plan.route, changed:count, skipped:plan.selection.length-count}
    })
    batchHistory.unshift({batchId, origin:'ui', createdAt:now, writtenAt:now, items})
    refresh()
    for (const fn of controls) fn()
    return {batchId, revision:++view.llmRevision, results}
  }
  function changedView() {
    view.revision++
    refresh()
    return view
  }
  function handle(method, args) {
    const group = view.groups.find(g=>g.groupId===args.groupId)
    switch(method) {
      case 'preferences.get': return prefs
      case 'preferences.change': {
        if(args.kind==='enhanced') prefs.enhanced = args.enabled
        else if(args.kind==='group') prefs.lastGroup = args.groupId
        else {
          const key = {favorite:'favorites',hide:'hidden',recent:'recent'}[args.kind]
          prefs[key] = prefs[key].filter(r=>r.routeId!==args.ref.routeId || r.modelId!==args.ref.modelId)
          if(args.enabled) prefs[key].unshift(args.ref)
        }
        storage.set(prefs)
        return prefs
      }
      case 'helper.status': return status()
      case 'groups.list': return view
      case 'groups.policy': group.policy=args.policy; return changedView()
      case 'groups.save': group.name=args.name; return changedView()
      case 'groups.authorize':
        Object.assign(group,{access:args.access,scopeId:'s-'+(++sequence),policy:{mode:'manual'},ignores:[]})
        return changedView()
      case 'groups.ignore':
        if (args.restore) group.ignores=group.ignores.filter(r=>r.kind!==args.rule.kind || r.routeId!==args.rule.routeId || r.value!==args.rule.value)
        else group.ignores.push(args.rule)
        if(args.rule.kind==='model') rows[args.rule.routeId].find(r=>r.modelId===args.rule.value).ignored=!args.restore
        return changedView()
      case 'sync.configure':
        view.enabled=args.enabled
        if(args.intervalHours) view.intervalHours=args.intervalHours
        return changedView()
      case 'catalog.list': return catalog(args.route)
      case 'catalog.public': return group.members.map(m=>catalog(m.routeId,'go-public'))
      case 'binding.diff': if(!args.discover) checked=true; return diff(args)
      case 'binding.lock': {
        const key=args.model+'/'+args.field, list=locked.get(args.route)??[]
        locked.set(args.route,args.locked?[...new Set([...list,key])]:list.filter(s=>s!==key))
        changedView()
        return {locked:locked.get(args.route)}
      }
      case 'updates.pending': return diff({},true)
      case 'updates.history': return batchHistory
      case 'updates.apply': return apply(args.plans)
      case 'binding.apply': {
        const result=apply([args])
        return {batchId:result.batchId,revision:result.revision,route:args.route,changed:result.results[0].changed}
      }
      case 'updates.previewUndo': return {token:'undo-'+args.batchId,items:batchHistory.find(b=>b.batchId===args.batchId).items}
      case 'updates.undo': {
        const batch = batchHistory.find(b=>b.batchId===args.batchId)
        if (args.token !== 'undo-' + args.batchId) throw Error('Stale undo token')
        const results = new Map()
        for (const item of batch.items) {
          item.status='undone'
          if(item.field==='add' || item.field==='remove') rows[item.routeId].find(r=>r.modelId===item.modelId).configured=item.field==='remove'
          else changed.delete(item.modelId)
          results.set(item.routeId, (results.get(item.routeId) ?? 0) + 1)
        }
        refresh()
        for(const fn of controls) fn()
        return {batchId:'undo-'+args.batchId,revision:++view.llmRevision,
          results:Array.from(results, ([route, changed]) => ({route,changed,skipped:0}))}
      }
      case 'prices.list': return { routes:members().map(m=>({route:m.routeId,displayName:m.routeId,declared:true,bound:true,
        models:m.models.map(r=>({id:r.modelId,name:r.name,price:{input:r.modelId === 'nova-fast' ? 12 : 99,output:199},source:'override'}))})) }
      case 'credentials.preview': return {revision:view.revision,llmRevision:view.llmRevision,references:group.members.map(m=>({ref:m.routeId+'-TEST',routes:[m.routeId]}))}
      case 'cache.refresh': return {cache:status().cache,online:true}
      default: throw new Error('Unsupported offline action '+method)
    }
  }
  const trace = document.querySelector('#fixture-trace')
  const calls = []
  function record(method,args) {
    calls.push(method)
    log.push({method,args:method==='credentials.replace'?{}:structuredClone(args)})
    if(params.has('log')){
      trace.hidden=false
      trace.querySelector('summary').textContent='RPC × '+calls.length+' · '+method
      trace.querySelector('pre').textContent=log.map(r=>r.method+' '+JSON.stringify(r.args)).join('\n')
    }
  }
  async function call(channel,endpoint,payload,signal) {
    if (channel !== '/api' || endpoint !== 'dsh-models-helper/rpc') console.error('Unexpected RPC endpoint')
    const {method,args={}}=structuredClone(payload)
    record(method,args)
    const fail = code=>({ok:false,error:{code:'models-helper/'+code,message:'fixture',details:{}}})
    if(params.get('fail')===method) return fail('transport')
    if(params.has('delay')) await new Promise(resolve=>setTimeout(resolve,Number(params.get('delay'))||60))
    if(signal?.aborted) return fail('transport')
    try { return {ok:true,value:structuredClone(handle(method,args))} }
    catch(e) { console.error(e.message); return fail('unknown-method') }
  }
  window.fixture = {calls,log,prefs,view,rows,params,text,lang,directoryFor,call,batchHistory}
  window.__ModuleLoader__ = {load(definition) {
    window.fixture.plugin=definition.factory(id=>{if(id==='react')return React;throw Error('unexpected import '+id)})
  }}
})()
