var e=(e,t,n)=>()=>{if(n)throw n[0];try{return e&&(t=e(e=0)),t}catch(e){throw n=[e],e}},t=(e,t)=>()=>(t||(e((t={exports:{}}).exports,t),e=null),t.exports);(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var n,r,i,a,o,s,c,l,u,d=e((()=>{n=globalThis,r=n.ShadowRoot&&(n.ShadyCSS===void 0||n.ShadyCSS.nativeShadow)&&`adoptedStyleSheets`in Document.prototype&&`replace`in CSSStyleSheet.prototype,i=Symbol(),a=new WeakMap,o=class{constructor(e,t,n){if(this._$cssResult$=!0,n!==i)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o,t=this.t;if(r&&e===void 0){let n=t!==void 0&&t.length===1;n&&(e=a.get(t)),e===void 0&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),n&&a.set(t,e))}return e}toString(){return this.cssText}},s=e=>new o(typeof e==`string`?e:e+``,void 0,i),c=(e,...t)=>{let n=e.length===1?e[0]:t.reduce((t,n,r)=>t+(e=>{if(!0===e._$cssResult$)return e.cssText;if(typeof e==`number`)return e;throw Error(`Value passed to 'css' function must be a 'css' function result: `+e+`. Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.`)})(n)+e[r+1],e[0]);return new o(n,e,i)},l=(e,t)=>{if(r)e.adoptedStyleSheets=t.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let r of t){let t=document.createElement(`style`),i=n.litNonce;i!==void 0&&t.setAttribute(`nonce`,i),t.textContent=r.cssText,e.appendChild(t)}},u=r?e=>e:e=>e instanceof CSSStyleSheet?(e=>{let t=``;for(let n of e.cssRules)t+=n.cssText;return s(t)})(e):e})),ee,te,ne,re,ie,ae,f,p,m,oe,h,g,_,v,y,b=e((()=>{d(),{is:ee,defineProperty:te,getOwnPropertyDescriptor:ne,getOwnPropertyNames:re,getOwnPropertySymbols:ie,getPrototypeOf:ae}=Object,f=globalThis,p=f.trustedTypes,m=p?p.emptyScript:``,oe=f.reactiveElementPolyfillSupport,h=(e,t)=>e,g={toAttribute(e,t){switch(t){case Boolean:e=e?m:null;break;case Object:case Array:e=e==null?e:JSON.stringify(e)}return e},fromAttribute(e,t){let n=e;switch(t){case Boolean:n=e!==null;break;case Number:n=e===null?null:Number(e);break;case Object:case Array:try{n=JSON.parse(e)}catch{n=null}}return n}},_=(e,t)=>!ee(e,t),v={attribute:!0,type:String,converter:g,reflect:!1,useDefault:!1,hasChanged:_},Symbol.metadata??=Symbol(`metadata`),f.litPropertyMetadata??=new WeakMap,y=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??=[]).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=v){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){let n=Symbol(),r=this.getPropertyDescriptor(e,n,t);r!==void 0&&te(this.prototype,e,r)}}static getPropertyDescriptor(e,t,n){let{get:r,set:i}=ne(this.prototype,e)??{get(){return this[t]},set(e){this[t]=e}};return{get:r,set(t){let a=r?.call(this);i?.call(this,t),this.requestUpdate(e,a,n)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??v}static _$Ei(){if(this.hasOwnProperty(h(`elementProperties`)))return;let e=ae(this);e.finalize(),e.l!==void 0&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(h(`finalized`)))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(h(`properties`))){let e=this.properties,t=[...re(e),...ie(e)];for(let n of t)this.createProperty(n,e[n])}let e=this[Symbol.metadata];if(e!==null){let t=litPropertyMetadata.get(e);if(t!==void 0)for(let[e,n]of t)this.elementProperties.set(e,n)}this._$Eh=new Map;for(let[e,t]of this.elementProperties){let n=this._$Eu(e,t);n!==void 0&&this._$Eh.set(n,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){let t=[];if(Array.isArray(e)){let n=new Set(e.flat(1/0).reverse());for(let e of n)t.unshift(u(e))}else e!==void 0&&t.push(u(e));return t}static _$Eu(e,t){let n=t.attribute;return!1===n?void 0:typeof n==`string`?n:typeof e==`string`?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??=new Set).add(e),this.renderRoot!==void 0&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){let e=new Map,t=this.constructor.elementProperties;for(let n of t.keys())this.hasOwnProperty(n)&&(e.set(n,this[n]),delete this[n]);e.size>0&&(this._$Ep=e)}createRenderRoot(){let e=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return l(e,this.constructor.elementStyles),e}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,n){this._$AK(e,n)}_$ET(e,t){let n=this.constructor.elementProperties.get(e),r=this.constructor._$Eu(e,n);if(r!==void 0&&!0===n.reflect){let i=(n.converter?.toAttribute===void 0?g:n.converter).toAttribute(t,n.type);this._$Em=e,i==null?this.removeAttribute(r):this.setAttribute(r,i),this._$Em=null}}_$AK(e,t){let n=this.constructor,r=n._$Eh.get(e);if(r!==void 0&&this._$Em!==r){let e=n.getPropertyOptions(r),i=typeof e.converter==`function`?{fromAttribute:e.converter}:e.converter?.fromAttribute===void 0?g:e.converter;this._$Em=r;let a=i.fromAttribute(t,e.type);this[r]=a??this._$Ej?.get(r)??a,this._$Em=null}}requestUpdate(e,t,n,r=!1,i){if(e!==void 0){let a=this.constructor;if(!1===r&&(i=this[e]),n??=a.getPropertyOptions(e),!((n.hasChanged??_)(i,t)||n.useDefault&&n.reflect&&i===this._$Ej?.get(e)&&!this.hasAttribute(a._$Eu(e,n))))return;this.C(e,t,n)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(e,t,{useDefault:n,reflect:r,wrapped:i},a){n&&!(this._$Ej??=new Map).has(e)&&(this._$Ej.set(e,a??t??this[e]),!0!==i||a!==void 0)||(this._$AL.has(e)||(this.hasUpdated||n||(t=void 0),this._$AL.set(e,t)),!0===r&&this._$Em!==e&&(this._$Eq??=new Set).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let e=this.scheduleUpdate();return e!=null&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[e,t]of this._$Ep)this[e]=t;this._$Ep=void 0}let e=this.constructor.elementProperties;if(e.size>0)for(let[t,n]of e){let{wrapped:e}=n,r=this[t];!0!==e||this._$AL.has(t)||r===void 0||this.C(t,void 0,n,r)}}let e=!1,t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),this._$EO?.forEach(e=>e.hostUpdate?.()),this.update(t)):this._$EM()}catch(t){throw e=!1,this._$EM(),t}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(e){}firstUpdated(e){}},y.elementStyles=[],y.shadowRootOptions={mode:`open`},y[h(`elementProperties`)]=new Map,y[h(`finalized`)]=new Map,oe?.({ReactiveElement:y}),(f.reactiveElementVersions??=[]).push(`2.1.2`)}));function se(e,t){if(!M(e)||!e.hasOwnProperty(`raw`))throw Error(`invalid template strings array`);return T===void 0?t:T.createHTML(t)}function x(e,t,n=e,r){if(t===U)return t;let i=r===void 0?n._$Cl:n._$Co?.[r],a=j(t)?void 0:t._$litDirective$;return i?.constructor!==a&&(i?._$AO?.(!1),a===void 0?i=void 0:(i=new a(e),i._$AT(e,n,r)),r===void 0?n._$Cl=i:(n._$Co??=[])[r]=i),i!==void 0&&(t=x(e,i._$AS(e,t.values),i,r)),t}var S,C,w,T,E,D,O,ce,k,A,j,M,le,N,P,F,I,L,R,z,B,V,H,U,W,G,K,ue,q,de,J,Y,fe,pe,me,he,ge,_e,X=e((()=>{S=globalThis,C=e=>e,w=S.trustedTypes,T=w?w.createPolicy(`lit-html`,{createHTML:e=>e}):void 0,E=`$lit$`,D=`lit$${Math.random().toFixed(9).slice(2)}$`,O=`?`+D,ce=`<${O}>`,k=document,A=()=>k.createComment(``),j=e=>e===null||typeof e!=`object`&&typeof e!=`function`,M=Array.isArray,le=e=>M(e)||typeof e?.[Symbol.iterator]==`function`,N=`[ 	
\f\r]`,P=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,F=/-->/g,I=/>/g,L=RegExp(`>|${N}(?:([^\\s"'>=/]+)(${N}*=${N}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,`g`),R=/'/g,z=/"/g,B=/^(?:script|style|textarea|title)$/i,V=e=>(t,...n)=>({_$litType$:e,strings:t,values:n}),H=V(1),V(2),V(3),U=Symbol.for(`lit-noChange`),W=Symbol.for(`lit-nothing`),G=new WeakMap,K=k.createTreeWalker(k,129),ue=(e,t)=>{let n=e.length-1,r=[],i,a=t===2?`<svg>`:t===3?`<math>`:``,o=P;for(let t=0;t<n;t++){let n=e[t],s,c,l=-1,u=0;for(;u<n.length&&(o.lastIndex=u,c=o.exec(n),c!==null);)u=o.lastIndex,o===P?c[1]===`!--`?o=F:c[1]===void 0?c[2]===void 0?c[3]!==void 0&&(o=L):(B.test(c[2])&&(i=RegExp(`</`+c[2],`g`)),o=L):o=I:o===L?c[0]===`>`?(o=i??P,l=-1):c[1]===void 0?l=-2:(l=o.lastIndex-c[2].length,s=c[1],o=c[3]===void 0?L:c[3]===`"`?z:R):o===z||o===R?o=L:o===F||o===I?o=P:(o=L,i=void 0);let d=o===L&&e[t+1].startsWith(`/>`)?` `:``;a+=o===P?n+ce:l>=0?(r.push(s),n.slice(0,l)+E+n.slice(l)+D+d):n+D+(l===-2?t:d)}return[se(e,a+(e[n]||`<?>`)+(t===2?`</svg>`:t===3?`</math>`:``)),r]},q=class e{constructor({strings:t,_$litType$:n},r){let i;this.parts=[];let a=0,o=0,s=t.length-1,c=this.parts,[l,u]=ue(t,n);if(this.el=e.createElement(l,r),K.currentNode=this.el.content,n===2||n===3){let e=this.el.content.firstChild;e.replaceWith(...e.childNodes)}for(;(i=K.nextNode())!==null&&c.length<s;){if(i.nodeType===1){if(i.hasAttributes())for(let e of i.getAttributeNames())if(e.endsWith(E)){let t=u[o++],n=i.getAttribute(e).split(D),r=/([.?@])?(.*)/.exec(t);c.push({type:1,index:a,name:r[2],strings:n,ctor:r[1]===`.`?fe:r[1]===`?`?pe:r[1]===`@`?me:Y}),i.removeAttribute(e)}else e.startsWith(D)&&(c.push({type:6,index:a}),i.removeAttribute(e));if(B.test(i.tagName)){let e=i.textContent.split(D),t=e.length-1;if(t>0){i.textContent=w?w.emptyScript:``;for(let n=0;n<t;n++)i.append(e[n],A()),K.nextNode(),c.push({type:2,index:++a});i.append(e[t],A())}}}else if(i.nodeType===8)if(i.data===O)c.push({type:2,index:a});else{let e=-1;for(;(e=i.data.indexOf(D,e+1))!==-1;)c.push({type:7,index:a}),e+=D.length-1}a++}}static createElement(e,t){let n=k.createElement(`template`);return n.innerHTML=e,n}},de=class{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){let{el:{content:t},parts:n}=this._$AD,r=(e?.creationScope??k).importNode(t,!0);K.currentNode=r;let i=K.nextNode(),a=0,o=0,s=n[0];for(;s!==void 0;){if(a===s.index){let t;s.type===2?t=new J(i,i.nextSibling,this,e):s.type===1?t=new s.ctor(i,s.name,s.strings,this,e):s.type===6&&(t=new he(i,this,e)),this._$AV.push(t),s=n[++o]}a!==s?.index&&(i=K.nextNode(),a++)}return K.currentNode=k,r}p(e){let t=0;for(let n of this._$AV)n!==void 0&&(n.strings===void 0?n._$AI(e[t]):(n._$AI(e,n,t),t+=n.strings.length-2)),t++}},J=class e{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,n,r){this.type=2,this._$AH=W,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=n,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode,t=this._$AM;return t!==void 0&&e?.nodeType===11&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=x(this,e,t),j(e)?e===W||e==null||e===``?(this._$AH!==W&&this._$AR(),this._$AH=W):e!==this._$AH&&e!==U&&this._(e):e._$litType$===void 0?e.nodeType===void 0?le(e)?this.k(e):this._(e):this.T(e):this.$(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==W&&j(this._$AH)?this._$AA.nextSibling.data=e:this.T(k.createTextNode(e)),this._$AH=e}$(e){let{values:t,_$litType$:n}=e,r=typeof n==`number`?this._$AC(e):(n.el===void 0&&(n.el=q.createElement(se(n.h,n.h[0]),this.options)),n);if(this._$AH?._$AD===r)this._$AH.p(t);else{let e=new de(r,this),n=e.u(this.options);e.p(t),this.T(n),this._$AH=e}}_$AC(e){let t=G.get(e.strings);return t===void 0&&G.set(e.strings,t=new q(e)),t}k(t){M(this._$AH)||(this._$AH=[],this._$AR());let n=this._$AH,r,i=0;for(let a of t)i===n.length?n.push(r=new e(this.O(A()),this.O(A()),this,this.options)):r=n[i],r._$AI(a),i++;i<n.length&&(this._$AR(r&&r._$AB.nextSibling,i),n.length=i)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){let t=C(e).nextSibling;C(e).remove(),e=t}}setConnected(e){this._$AM===void 0&&(this._$Cv=e,this._$AP?.(e))}},Y=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,n,r,i){this.type=1,this._$AH=W,this._$AN=void 0,this.element=e,this.name=t,this._$AM=r,this.options=i,n.length>2||n[0]!==``||n[1]!==``?(this._$AH=Array(n.length-1).fill(new String),this.strings=n):this._$AH=W}_$AI(e,t=this,n,r){let i=this.strings,a=!1;if(i===void 0)e=x(this,e,t,0),a=!j(e)||e!==this._$AH&&e!==U,a&&(this._$AH=e);else{let r=e,o,s;for(e=i[0],o=0;o<i.length-1;o++)s=x(this,r[n+o],t,o),s===U&&(s=this._$AH[o]),a||=!j(s)||s!==this._$AH[o],s===W?e=W:e!==W&&(e+=(s??``)+i[o+1]),this._$AH[o]=s}a&&!r&&this.j(e)}j(e){e===W?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??``)}},fe=class extends Y{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===W?void 0:e}},pe=class extends Y{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==W)}},me=class extends Y{constructor(e,t,n,r,i){super(e,t,n,r,i),this.type=5}_$AI(e,t=this){if((e=x(this,e,t,0)??W)===U)return;let n=this._$AH,r=e===W&&n!==W||e.capture!==n.capture||e.once!==n.once||e.passive!==n.passive,i=e!==W&&(n===W||r);r&&this.element.removeEventListener(this.name,this,n),i&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){typeof this._$AH==`function`?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}},he=class{constructor(e,t,n){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=n}get _$AU(){return this._$AM._$AU}_$AI(e){x(this,e)}},ge=S.litHtmlPolyfillSupport,ge?.(q,J),(S.litHtmlVersions??=[]).push(`3.3.3`),_e=(e,t,n)=>{let r=n?.renderBefore??t,i=r._$litPart$;if(i===void 0){let e=n?.renderBefore??null;r._$litPart$=i=new J(t.insertBefore(A(),e),e,void 0,n??{})}return i._$AI(e),i}})),Z,Q,ve,ye=e((()=>{b(),b(),X(),X(),Z=globalThis,Q=class extends y{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let e=super.createRenderRoot();return this.renderOptions.renderBefore??=e.firstChild,e}update(e){let t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=_e(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return U}},Q._$litElement$=!0,Q.finalized=!0,Z.litElementHydrateSupport?.({LitElement:Q}),ve=Z.litElementPolyfillSupport,ve?.({LitElement:Q}),(Z.litElementVersions??=[]).push(`4.2.2`)})),be=e((()=>{})),$=e((()=>{b(),X(),ye(),be()})),xe,Se=e((()=>{$(),xe=c`
  :host {
    display: block;
    font-family: var(--font-sans);
  }

  .shell-container {
    position: relative;
    display: flex;
    flex-direction: row;
    min-height: 100vh;
    width: 100vw;
    justify-content: center;
    align-items: center;
    background: var(--background);
  }
  .shell-sidebar {
    position: absolute;
    left: 160px;
    top: 54%;
    transform: translateY(-50%);
    z-index: 100;
    flex-direction: column;
    text-align: center;
  }

  .game-shell {
    position: relative;
    width: 100%;
    max-width: 1000px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background: var(--background);
    color: var(--foreground);
    padding: 24px;
    box-sizing: border-box;
    flex: 1;
  }

  /* ---------- Header stats ---------- */

  .stats {
    display: flex;
    width: 100%;
    max-width: 28rem;
    align-items: flex-end;
    justify-content: space-between;
    animation: fade-in 0.6s ease-out both;
  }

  .stat-block {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .stat-block.right {
    text-align: right;
  }

  .stat-label {
    font-size: 14px;
    font-weight: 700;
    text-transform: uppercase;
    line-height: 1;
    letter-spacing: 0.2em;
    color: var(--muted);
  }

  .stat-value {
    font-variant-numeric: tabular-nums;
  }
  .stat-value.score {
    font-size: 1.875rem;
    font-weight: 800;
  }
  .stat-value.time {
    font-size: 1.875rem;
    font-weight: 700;
    color: var(--primary);
  }

  /* ---------- Board ---------- */

  .board-wrap {
    position: relative;
    margin-top: 48px;

    width: 100%;
    max-width: 28rem;
    border-radius: 2.5rem;
    background: var(--game-board);
    box-shadow: var(--shadow-board);
    outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
    padding: 24px;
    box-sizing: border-box;
    cursor: none;
  }

  .board {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-auto-rows: min-content;
    gap: 16px;
    width: 100%;
    height: fit-content;
  }

  .hole {
    position: relative;
    display: flex;
    aspect-ratio: 1;
    width: 100%;
    align-items: flex-end;
    justify-content: center;
    overflow: hidden;
    border-radius: 50%;
    border: none;
    padding: 0;
    cursor: none;
    background: color-mix(in srgb, var(--dirt) 100%, transparent);
    opacity: 0.8;
    box-shadow: inset 0 0 0 8px
      color-mix(in srgb, var(--foreground) 50%, transparent);
    transition: transform 0.15s ease;
  }
  .hole:active:not(:disabled) {
    transform: scale(0.95);
  }

  .hole-inner {
    position: relative;
    display: flex;
    height: 100%;
    width: 100%;
    align-items: flex-end;
    justify-content: center;
  }

  .mole {
    display: flex;
    width: 80%;
    aspect-ratio: 1 / 1;
    flex-direction: column;
    align-items: center;
    border-radius: 50% 50% 0 0;
    background: var(--mole);
    padding-top: 16px;
    box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.15);
    transform: translateY(100%);
    box-sizing: border-box;
  }
  .mole.up {
    animation: mole-pop 0.4s var(--ease-elastic) both;
  }
  .mole.hit {
    animation: mole-hide 0.28s ease-in both;
  }
  .mole.escaping {
    animation: mole-hide 0.28s ease-in both;
  }

  .eyes {
    display: flex;
    gap: 8px;
  }
  .eyes span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--foreground) 80%, transparent);
  }
  .nose {
    margin-top: 8px;
    width: 12px;
    height: 8px;
    border-radius: 50%;
    background: var(--mole-nose);
  }

  .score-float {
    position: absolute;
    top: 33%;
    left: 50%;
    transform: translateX(-50%);
    font-size: 20px;
    font-weight: 700;
    color: var(--primary);
    pointer-events: none;
    animation: score-float 0.8s ease-out both;
  }

  .dust {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 10%;
    height: 20%;
    pointer-events: none;
  }
  .dust .speck {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 8px;
    height: 6px;
    border-radius: 40% 60% 55% 45% / 50% 40% 60% 50%;
    background: var(--dirt);
    opacity: 0;
    animation: dust-burst 0.5s ease-out forwards;
  }
  .dust .speck:nth-child(1) {
    --dx: -20px;
    --dy: -4px;
    --rot: -140deg;
    width: 7px;
    height: 6px;
  }
  .dust .speck:nth-child(2) {
    --dx: 20px;
    --dy: -6px;
    --rot: 160deg;
    width: 9px;
    height: 7px;
  }
  .dust .speck:nth-child(3) {
    --dx: -12px;
    --dy: -18px;
    --rot: 200deg;
    width: 6px;
    height: 5px;
  }
  .dust .speck:nth-child(4) {
    --dx: 12px;
    --dy: -20px;
    --rot: -180deg;
    width: 8px;
    height: 6px;
  }
  .dust .speck:nth-child(5) {
    --dx: -26px;
    --dy: 6px;
    --rot: 120deg;
    width: 7px;
    height: 8px;
  }
  .dust .speck:nth-child(6) {
    --dx: 26px;
    --dy: 4px;
    --rot: -160deg;
    width: 9px;
    height: 6px;
  }

  /* ---------- Hammer cursor ---------- */

  .hammer-outer {
    position: fixed;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    z-index: 999;
    will-change: transform;
  }

  .hammer-icon {
    position: absolute;
    top: -104px;
    left: -12px;
    transform-origin: 80px 166px;
    transform: rotate(-18deg);
    opacity: 0;
    transition: opacity 0.15s ease;
    filter: drop-shadow(0 4px 4px rgb(0 0 0 / 0.25));
  }
  .hammer-icon.visible {
    opacity: 0.85;
  }
  .hammer-icon.swing {
    animation: hammer-swing 0.18s ease-in-out;
  }

  .blob {
    position: absolute;
    border-radius: 50%;
    filter: blur(24px);
    pointer-events: none;
  }
  .blob-a {
    bottom: -16px;
    left: -16px;
    height: 48px;
    width: 48px;
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
  }
  .blob-b {
    top: -16px;
    right: -16px;
    height: 64px;
    width: 64px;
    background: color-mix(in srgb, var(--primary) 10%, transparent);
  }

  /* ---------- Footer / controls ---------- */

  .controls {
    margin-top: 48px;
    display: flex;
    width: 100%;
    max-width: 28rem;
    flex-direction: column;
    align-items: center;
    gap: 24px;
  }

  .start-btn {
    position: relative;
    overflow: hidden;
    border-radius: 999px;
    border: none;
    cursor: pointer;
    background: var(--primary);
    padding: 16px 40px;
    font-weight: 700;
    color: var(--primary-foreground);
    box-shadow: var(--shadow-button);
    transition:
      transform 0.15s ease,
      box-shadow 0.15s ease;
  }
  .start-btn:active {
    transform: translateY(8px);
    box-shadow: none;
  }
  .start-btn span {
    font-size: 18px;
    text-transform: uppercase;
    letter-spacing: 0.15em;
  }

  .hint {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--muted-foreground);
    z-index: 9999;
    padding: 2px;
  }
  .hint p {
    margin: 0;
    font-size: 14px;
    font-style: italic;
    font-family: var(--font-serif);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--primary);
  }
  .dot.pulse {
    animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
  }
  .dot.faded {
    background: color-mix(in srgb, var(--primary) 40%, transparent);
    margin: 0 auto;
    display: flex;
    margin-top: 2px;
    margin-bottom: 2px;
  }

  /* ---------- Game over overlay ---------- */

  .overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--background) 80%, transparent);
    backdrop-filter: blur(4px);
    padding: 24px;
    animation: fade-in 0.6s ease-out both;
    box-sizing: border-box;
  }

  .overlay-card {
    width: 100%;
    max-width: 20rem;
    border-radius: 3rem;
    background: var(--card);
    padding: 55px;
    text-align: center;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
    outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
    box-sizing: border-box;
    gap: 5px;
    z-index: 9999;
  }

  .overlay-card h2 {
    margin: 0 0 8px;
    font-size: 1.875rem;
    font-weight: 800;
    color: var(--foreground);
  }
  .overlay-card .subtitle {
    margin: 0 0 24px;
    font-size: 14px;
    color: var(--muted-foreground);
  }
  .final-score {
    margin-bottom: 32px;
    font-size: 3rem;
    font-weight: 900;
    color: var(--primary);
  }
  .play-again {
    width: 100%;
    border: none;
    border-radius: 16px;
    cursor: pointer;
    background: var(--foreground);
    padding: 16px;
    font-weight: 700;
    color: var(--background);
    transition: opacity 0.15s ease;
  }
  .play-again:hover {
    opacity: 0.9;
  }

  /* ---------- Ambient background blobs ---------- */

  .bg-blobs {
    position: fixed;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
  }
  .bg-blob-1 {
    position: absolute;
    top: 10%;
    left: 5%;
    width: 400px;
    height: 400px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--primary) 5%, transparent);
    filter: blur(80px);
  }
  .bg-blob-2 {
    position: absolute;
    bottom: 5%;
    right: 0;
    width: 500px;
    height: 500px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
    filter: blur(80px);
  }

  /* ---------- Keyframes ---------- */

  @keyframes fade-in {
    0% {
      opacity: 0;
      transform: translateY(10px);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes mole-pop {
    0% {
      transform: translateY(100%) scale(0.8);
      opacity: 0;
    }
    100% {
      transform: translateY(0) scale(1);
      opacity: 1;
    }
  }

  @keyframes mole-hide {
    0% {
      transform: translateY(0) scale(1, 1);
    }
    25% {
      transform: translateY(0) scale(1.2, 0.75);
    }
    60% {
      transform: translateY(45%) scale(0.9, 1.05);
    }
    100% {
      transform: translateY(100%) scale(1, 1);
    }
  }

  @keyframes hammer-swing {
    0% {
      transform: rotate(-18deg);
    }
    55% {
      transform: rotate(42deg);
    }
    100% {
      transform: rotate(-18deg);
    }
  }

  @keyframes dust-burst {
    0% {
      transform: translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(0.6);
      opacity: 0.9;
    }
    100% {
      transform: translate(-50%, -50%) translate(var(--dx), var(--dy))
        rotate(var(--rot, 180deg)) scale(1.3);
      opacity: 0;
    }
  }

  @keyframes score-float {
    0% {
      transform: translateX(-50%) translateY(0);
      opacity: 1;
    }
    100% {
      transform: translateX(-50%) translateY(-40px);
      opacity: 0;
    }
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.5;
    }
  }

  /* ---------- Level Up Animation ---------- */

  .shell-sidebar.level-up-flash {
    animation: sidebar-shake 0.5s ease-in-out;
  }

  .shell-sidebar.level-up-flash ::part(score-bar),
  .shell-sidebar.level-up-flash score-board {
    position: relative;
  }

  /* Pseudo-element creates the vibrant gradient wave that shoots from bottom to top */
  .shell-sidebar.level-up-flash::after {
    content: "";
    position: absolute;
    inset: -20px -10px;
    border-radius: 16px;
    pointer-events: none;
    z-index: 10;
    background: linear-gradient(
      0deg,
      #ff007f 0%,
      #7928ca 30%,
      #00dfd8 60%,
      transparent 100%
    );
    background-size: 100% 300%;
    background-position: 0% 100%;
    mix-blend-mode: screen;
    animation: super-gradient-rise 1.2s cubic-bezier(0.25, 1, 0.5, 1) forwards;
  }

  @keyframes super-gradient-rise {
    0% {
      background-position: 0% 100%;
      opacity: 0;
    }
    15% {
      opacity: 1;
    }
    70% {
      opacity: 0.9;
    }
    100% {
      background-position: 0% 0%;
      opacity: 0;
    }
  }

  @keyframes sidebar-shake {
    0%,
    100% {
      transform: translateY(-50%) scale(1);
    }
    20% {
      transform: translateY(-54%) scale(1.1);
    }
    40% {
      transform: translateY(-48%) scale(0.95);
    }
    60% {
      transform: translateY(-52%) scale(1.05);
    }
    80% {
      transform: translateY(-49%) scale(0.98);
    }
  }

  .countdown-overlay {
    background: color-mix(in srgb, var(--background) 40%, transparent);
    backdrop-filter: blur(8px);
  }

  .countdown-number {
    font-size: 8rem;
    font-weight: 900;
    color: var(--primary);
    text-shadow: 0 0 30px color-mix(in srgb, var(--primary) 50%, transparent);
    animation: count-boom 0.9s cubic-bezier(0.175, 0.885, 0.32, 1.275) infinite;
  }

  .countdown-number.go {
    color: #00dfd8;
    text-shadow: 0 0 40px rgba(0, 223, 216, 0.6);
  }

  @keyframes count-boom {
    0% {
      transform: scale(0.3);
      opacity: 0;
    }
    30% {
      transform: scale(1.1);
      opacity: 1;
    }
    70% {
      transform: scale(1);
      opacity: 1;
    }
    100% {
      transform: scale(1.4);
      opacity: 0;
    }
  }

  .combo-badge {
    margin-top: 4px;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #ff007f;
    text-shadow: 0 0 12px rgba(255, 0, 127, 0.5);
  }

  .combo-badge.combo-pop {
    animation: combo-pop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  @keyframes combo-pop {
    0% {
      transform: scale(0.7);
      opacity: 0.4;
    }
    50% {
      transform: scale(1.25);
      opacity: 1;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  .switch-mode {
    position: relative;
    border: none;
    cursor: pointer;
    background: black;
    color: white;
  }
  .switch-mode:active {
    box-shadow: none;
    background: gray;
  }
  .change-mode {
    width: 50px;
    height: 20px;
    margin: 0 auto;

    display: flex;
    align-items: center;
    justify-content: center;

    flex-direction: row;
    border: none;
    background: rgb(23, 22, 22);
    gap: 10px;
    border-radius: 5px;
    color: white;
    font-size: 14px;

    cursor: pointer;
    font-weight: 500;
  }
  .mode-2d:hover {
    background: rgb(58, 58, 58);
    border-top-left-radius: 5px;
    border-bottom-left-radius: 5px;
  }
  .mode-2d.clicked {
    background: orange;
    border-top-left-radius: 5px;
    border-bottom-left-radius: 5px;
  }

  .mode-3d:hover {
    background: rgb(58, 58, 58);
    border-top-right-radius: 5px;
    border-bottom-right-radius: 5px;
  }
  .mode-3d.clicked {
    background: orange;
    border-top-right-radius: 5px;
    border-bottom-right-radius: 5px;
  }
`})),Ce=t((()=>{$();var e=class extends Q{static properties={score:{type:Number},target:{type:Number}};static styles=c`
    .progress-container {
      background: rgba(0, 174, 255, 0.73);
      border: 2px solid rgba(0, 174, 255, 0.63);
      width: 30px;
      height: 250px;
      border-radius: 15px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);

      display: flex;
      flex-direction: column;
      justify-content: flex-end;
    }

    .progress-fill {
      background: orange;
      width: 100%;
      border-radius: 12px;
      transition: height 0.3s cubic-bezier(0.4, 0, 0.2, 1); /* Smoother elastic fill easing */
    }
  `;render(){let e=`${Math.min(1,this.score/this.target)*100}%`;return H`
      <div class="progress-container">
        <!-- Fills from bottom-to-top thanks to flex alignment -->
        <div class="progress-fill" style="height: ${e}"></div>
      </div>
    `}};customElements.define(`score-board`,e)}));function we(){return H`
    <div id="hammer" class="hammer-outer">
      <div id="hammer-icon" class="hammer-icon">
        <svg viewBox="0 0 120 140" width="160" height="187">
          <!-- handle -->
          <rect
            x="52"
            y="56"
            width="16"
            height="68"
            rx="7"
            fill="#a0703f"
            stroke="#6b4423"
            stroke-width="2"
          />
          <line
            x1="58"
            y1="62"
            x2="58"
            y2="118"
            stroke="#7a5230"
            stroke-width="1.5"
            opacity="0.5"
          />
          <line
            x1="63"
            y1="64"
            x2="63"
            y2="116"
            stroke="#7a5230"
            stroke-width="1.5"
            opacity="0.4"
          />

          <!-- mallet head -->
          <rect
            x="6"
            y="8"
            width="108"
            height="56"
            rx="26"
            fill="#b8835a"
            stroke="#6b4423"
            stroke-width="3"
          />
          <!-- barrel end caps for a rounded, 3D wood-block look -->
          <ellipse
            cx="20"
            cy="36"
            rx="15"
            ry="29"
            fill="#c79770"
            stroke="#6b4423"
            stroke-width="2"
          />

          <!--
                <ellipse
                  cx="100"
                  cy="36"
                  rx="15"
                  ry="29"
                  fill="#8f5f38"
                  stroke="#6b4423"
                  stroke-width="2"
                />
              -->

          <!-- wood grain -->
          <path
            d="M 32 20 Q 60 16 88 20"
            stroke="#7a5230"
            stroke-width="2"
            fill="none"
            opacity="0.45"
          />
          <path
            d="M 32 36 Q 60 32 88 36"
            stroke="#7a5230"
            stroke-width="2"
            fill="none"
            opacity="0.45"
          />
          <path
            d="M 32 52 Q 60 48 88 52"
            stroke="#7a5230"
            stroke-width="2"
            fill="none"
            opacity="0.45"
          />
        </svg>
      </div>
    </div>
  `}var Te=e((()=>{$()})),Ee=t((()=>{$(),Se(),Ce(),Te();var e=30,t=9,n=10,r=Array.from({length:t},(e,t)=>t),i=[{streak:15,mult:20},{streak:8,mult:15},{streak:4,mult:6},{streak:3,mult:3},{streak:2,mult:2},{streak:0,mult:1}];function a(e){return i.find(t=>e>=t.streak).mult}function o(e){let t=Math.max(0,Math.ceil(e)),n=Math.floor(t/60),r=t%60;return`${n}:${String(r).padStart(2,`0`)}`}function s(e){return e.toLocaleString()}var c=class extends Q{static properties={level:{type:Number,state:!0},score:{type:Number,state:!0},level_targets:{type:[Number],state:!0},timeLeft:{type:Number,state:!0},mode2D:{type:Boolean,state:!0},playing:{type:Boolean,state:!0},nextLevel:{type:Boolean,state:!0},gameOver:{type:Boolean,state:!0},activeHoles:{type:Object,state:!0},hitEffects:{type:Object,state:!0},countdownVal:{type:Number,state:!0},streak:{type:Number,state:!0},won:{type:Boolean,state:!0}};constructor(){super(),this.level=1,this.score=0,this.level_targets=[100,400,1e3,2e3,4e3,6e3,1e4,14e3,2e4],this.timeLeft=e,this.mode2D=!0,this.playing=!1,this.nextLevel=!1,this.gameOver=!1,this.activeHoles=new Set,this.hitEffects={},this._hitPoints={},this.countdownVal=-1,this._tickInterval=null,this._spawnTimeout=null,this._hideTimeouts=new Set,this._hitTimeouts=new Set,this._hammerOuter=null,this._hammerIcon=null,this._onPointerMove=e=>this._updateHammerPosition(e)}static styles=xe;firstUpdated(){this._hammerOuter=this.renderRoot.getElementById(`hammer`),this._hammerIcon=this.renderRoot.getElementById(`hammer-icon`),this._hammerIcon?.addEventListener(`animationend`,()=>{this._hammerIcon.classList.remove(`swing`)})}connectedCallback(){super.connectedCallback(),this._initWebSocket()}_initWebSocket(){this._ws=new WebSocket(`ws://159.13.45.162:8080`),this._ws.onopen=()=>{console.log(`🎮 Connected to local Whack-A-Mole ESP32 Server!`)},this._ws.onmessage=e=>{try{let t=JSON.parse(e.data);if(t.col!==void 0&&t.row!==void 0){let e=(t.row-1)*3+t.col;console.log(`⚡ ESP32 Sensor Hit! Col: ${t.col}, Row: ${t.row} -> Hole Index: ${e}`),this.whack(e)}}catch(e){console.error(`Failed to parse WebSocket message:`,e)}},this._ws.onclose=()=>{console.warn(`WebSocket disconnected. Retrying in 3 seconds...`),setTimeout(()=>this._initWebSocket(),3e3)}}disconnectedCallback(){super.disconnectedCallback(),this._clearAllTimers(),this._ws&&this._ws.close()}_updateHammerPosition(e){this._hammerOuter&&(this._hammerOuter.style.transform=`translate3d(${e.clientX+20}px, ${e.clientY+40}px, 0)`)}_showHammer(){this._hammerIcon?.classList.add(`visible`)}_hideHammer(){this._hammerIcon?.classList.remove(`visible`)}_swingHammer(){!this._hammerIcon||!this.playing||(this._hammerIcon.classList.remove(`swing`),this._hammerIcon.offsetWidth,this._hammerIcon.classList.add(`swing`))}_clearAllTimers(){clearInterval(this._tickInterval),clearTimeout(this._spawnTimeout),this._hideTimeouts.forEach(e=>clearTimeout(e)),this._hitTimeouts.forEach(e=>clearTimeout(e)),this._hideTimeouts.clear(),this._hitTimeouts.clear()}startGame(){this._clearAllTimers(),this.score=0,this.level=1,this.streak=0,this.timeLeft=e,this.activeHoles=new Set,this.hitEffects={},this.gameOver=!1,this.playing=!0,this._tickInterval=setInterval(()=>this._tick(),1e3),this._spawnTimeout=setTimeout(()=>this._spawnMole(),400)}_switchMode(){this.mode2D=!this.mode2D,this.dispatchEvent(new CustomEvent(`toggle-change`,{detail:{checked:this.mode2D},bubbles:!0,composed:!0}))}menu(){this._clearAllTimers(),this.score=0,this.gameOver=!1,this.playing=!1}_countdownTick(){this.countdownVal>0?--this.countdownVal:(clearInterval(this._tickInterval),this.countdownVal=-1,this._tickInterval=setInterval(()=>this._tick(),1e3),this._spawnTimeout=setTimeout(()=>this._spawnMole(),400))}_tick(){let e=this.timeLeft-1;e<=0?(this.timeLeft=0,this._endGame()):this.timeLeft=e}_endGame(){this.playing=!1,this.activeHoles=new Set,this.hitEffects={},this.gameOver=!0,this.streak=0,this._clearAllTimers()}_winGame(){this.playing=!1,this.activeHoles=new Set,this.hitEffects={},this.won=!0,this.gameOver=!0,this.streak=0,this._clearAllTimers()}_spawnMole(){if(!this.playing||this.nextLevel)return;if(this.activeHoles.size<t){let e=r.filter(e=>!this.activeHoles.has(e));if(e.length>0){let t=e[Math.floor(Math.random()*e.length)],n=new Set(this.activeHoles);n.add(t),this.activeHoles=n}}let e=this.getHideDelay(this.level),n=setTimeout(()=>{if(this._hideTimeouts.delete(n),!this.playing||this.nextLevel)return;let e=new Set,t=this.getEscapeChance(this.level);this.activeHoles.forEach(n=>{Math.random()>=t?e.add(n):(this._escapingHoles=this._escapingHoles||new Set,this._escapingHoles.add(n),this.streak=0,setTimeout(()=>this._escapingHoles?.delete(n),400))}),this.activeHoles=e},e);this._hideTimeouts.add(n);let i=this.getSpawnDelay(this.level);this._spawnTimeout=setTimeout(()=>this._spawnMole(),i)}whack(e){if(this._reachedMax()&&this._winGame(),!this.playing||!this.activeHoles.has(e)||this.nextLevel)return;let t=this.renderRoot.querySelectorAll(`.hole`)[e];if(t&&this._hammerOuter){let e=t.getBoundingClientRect(),n=e.left+e.width/2,r=e.top+e.height/2;this._hammerOuter.style.transform=`translate3d(${n}px, ${r}px, 0)`,this._showHammer()}this._swingHammer();let r=new Set(this.activeHoles);r.delete(e),this.activeHoles=r,this.streak+=1;let i=n*a(this.streak);this.score+=i,this._hitPoints[e]=i,this.updateComplete.then(()=>this._pulseCombo()),this.hitEffects={...this.hitEffects,[e]:Date.now(),points:i},this.level<=this.level_targets.length&&this.score>=this.level_targets[this.level-1]&&(this.nextLevel=!0);let o=setTimeout(()=>{this._hitTimeouts.delete(o);let t={...this.hitEffects};delete t[e],this.hitEffects=t,delete this._hitPoints[e]},800);this._hitTimeouts.add(o)}_reachedMax(){return this.level>this.level_targets.length}_pulseCombo(){let e=this.renderRoot.querySelector(`.combo-badge`);e&&(e.classList.remove(`combo-pop`),e.offsetWidth,e.classList.add(`combo-pop`))}loadBar(){if(this.playing||(this._clearAllTimers(),this.nextLevel=!1),this.nextLevel){if(this.levelUp(),this.nextLevel=!1,this.gameOver)return this.loadBar();clearInterval(this._tickInterval),clearTimeout(this._spawnTimeout),this.activeHoles=new Set,this.countdownVal=3,this._tickInterval=setInterval(()=>this._countdownTick(),1e3)}return H`<div class="shell-sidebar">
      ${this.level}
      <score-board
        .score=${this.score}
        .target=${this.level_targets[this.level-1]}
      ></score-board>
    </div>`}getEscapeChance(e){return .15+.17*Math.min(1,((e-1)/9)**2)}getSpawnDelay(e){let t=Math.min(1,((e-1)/9)**2),n=400+-150*t,r=600+-250*t;return Math.random()*r+n}animateLoadBar(){let e=this.renderRoot.querySelector(`.shell-sidebar`);e&&(e.classList.remove(`level-up-flash`),e.offsetWidth,e.classList.add(`level-up-flash`),setTimeout(()=>{e.classList.remove(`level-up-flash`)},1200))}levelUp(){if(this.level+=1,this._reachedMax()){this._winGame();return}this.timeLeft+=e}getHideDelay(e){let t=Math.min(1,((e-1)/9)**2),n=700+-150*t,r=800+-150*t;return Math.random()*r+n}render(){return H`
      <div class="shell-container">
        <div class="game-shell">
          <header class="stats">
            <div class="stat-block left">
              <span class="stat-label">Current Score</span>
              <div class="stat-value score">${s(this.score)}</div>
              ${this.streak>=2?H`<div class="combo-badge">
                    ×${a(this.streak)} COMBO
                  </div>`:``}
            </div>
            <div class="stat-block right">
              <span class="stat-label">Time Left</span>
              <div class="stat-value time">${o(this.timeLeft)}</div>
            </div>
          </header>

          <main
            class="board-wrap"
            @pointermove=${this._onPointerMove}
            @pointerenter=${()=>this._showHammer()}
            @pointerleave=${()=>this._hideHammer()}
          >
            <div class="board">
              ${r.map(e=>this._renderHole(e))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>
          </main>

          ${we()}

          <footer class="controls">
            ${!this.playing&&!this.gameOver?H`
                  <button class="start-btn" @click=${()=>this.startGame()}>
                    <span>Start Whackin'</span>
                  </button>

                  <div class="change-mode" @click=${()=>this._switchMode()}>
                    <span class="mode-2d ${this.mode2D?`clicked`:``}">
                      2D
                    </span>
                    <span class="mode-3d ${this.mode2D?``:`clicked`}">
                      3D
                    </span>
                  </div>
                `:``}
            ${this.playing?H`
                  <div class="hint">
                    <div class="dot pulse"></div>
                    <p>Tap the moles before they hide!</p>
                    <div class="dot pulse"></div>
                  </div>
                `:``}
            ${!this.playing&&!this.gameOver?H`
                  <div class="hint">
                    <div class="dot faded"></div>
                    <p>The friendliest moles in the neighborhood.</p>
                    <div class="dot faded"></div>
                  </div>
                `:``}
          </footer>

          ${this.gameOver?H`
                <div class="overlay">
                  <div class="overlay-card">
                    <h2>${this.won?`You Win!`:`Great Harvest!`}</h2>
                    <p class="subtitle">
                      ${this.won?`You cleared all 10 levels! Final tally:`:H`You bashed
                          ${Math.floor(this.score/n)} moles back
                          into their cozy tunnels.`}
                    </p>
                    <div class="final-score">${s(this.score)}</div>
                    <button class="play-again" @click=${()=>this.startGame()}>
                      Play Again
                    </button>
                    <div class="dot faded"></div>
                    <button class="play-again" @click=${()=>this.menu()}>
                      Menu
                    </button>
                  </div>
                </div>
              `:``}
          ${this.countdownVal>=0?H`
                <div class="overlay countdown-overlay">
                  <div
                    class="countdown-number ${this.countdownVal===0?`go`:``}"
                  >
                    ${this.countdownVal===0?`GO!`:this.countdownVal}
                  </div>
                </div>
              `:``}

          <div class="bg-blobs">
            <div class="bg-blob-1"></div>
            <div class="bg-blob-2"></div>
          </div>

          ${this.loadBar()}
        </div>
      </div>
    `}_renderHole(e){let t=this.activeHoles.has(e);this.hitEffects[e];let r=!!this.hitEffects[e],i=this._escapingHoles?.has(e);return H`
      <button
        class="hole"
        ?disabled=${!t}
        aria-label=${t?`Whack the mole`:`Empty hole`}
        @click=${()=>this.whack(e)}
        @mouseenter=${()=>{this.mode2D||this.whack(e)}}
      >
        <div class="hole-inner">
          <div class=${`mole${t?` up`:``}${r?` hit`:``}${i?` escaping`:``}`}>
            <div class="eyes"><span></span><span></span></div>
            <div class="nose"></div>
          </div>
          ${r?H`
                <div class="dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="score-float">
                  +${this._hitPoints[e]||n}
                </div>
              `:``}
        </div>
      </button>
    `}};customElements.define(`canvas-frame`,c)})),De=t((()=>{$(),Ee();var e=class extends Q{static styles=c`
    :host {
      display: block;
      min-height: 100vh;
      width: 100%;
    }

    canvas-frame {
      display: block;
      min-height: 100vh;
    }
  `;render(){return H`<canvas-frame></canvas-frame>`}};customElements.define(`main-game`,e)}));t((()=>{De()}))();