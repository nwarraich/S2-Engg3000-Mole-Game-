var e=(e,t,n)=>()=>{if(n)throw n[0];try{return e&&(t=e(e=0)),t}catch(e){throw n=[e],e}},t=(e,t)=>()=>(t||(e((t={exports:{}}).exports,t,t.exports),e=null),t.exports);(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var n,r,i,a,o,s,c,l,u,d=e((()=>{n=globalThis,r=n.ShadowRoot&&(n.ShadyCSS===void 0||n.ShadyCSS.nativeShadow)&&`adoptedStyleSheets`in Document.prototype&&`replace`in CSSStyleSheet.prototype,i=Symbol(),a=new WeakMap,o=class{constructor(e,t,n){if(this._$cssResult$=!0,n!==i)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o,t=this.t;if(r&&e===void 0){let n=t!==void 0&&t.length===1;n&&(e=a.get(t)),e===void 0&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),n&&a.set(t,e))}return e}toString(){return this.cssText}},s=e=>new o(typeof e==`string`?e:e+``,void 0,i),c=(e,...t)=>{let n=e.length===1?e[0]:t.reduce((t,n,r)=>t+(e=>{if(!0===e._$cssResult$)return e.cssText;if(typeof e==`number`)return e;throw Error(`Value passed to 'css' function must be a 'css' function result: `+e+`. Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.`)})(n)+e[r+1],e[0]);return new o(n,e,i)},l=(e,t)=>{if(r)e.adoptedStyleSheets=t.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let r of t){let t=document.createElement(`style`),i=n.litNonce;i!==void 0&&t.setAttribute(`nonce`,i),t.textContent=r.cssText,e.appendChild(t)}},u=r?e=>e:e=>e instanceof CSSStyleSheet?(e=>{let t=``;for(let n of e.cssRules)t+=n.cssText;return s(t)})(e):e})),ee,te,ne,re,ie,f,p,m,ae,oe,h,g,_,v,y,b=e((()=>{d(),{is:ee,defineProperty:te,getOwnPropertyDescriptor:ne,getOwnPropertyNames:re,getOwnPropertySymbols:ie,getPrototypeOf:f}=Object,p=globalThis,m=p.trustedTypes,ae=m?m.emptyScript:``,oe=p.reactiveElementPolyfillSupport,h=(e,t)=>e,g={toAttribute(e,t){switch(t){case Boolean:e=e?ae:null;break;case Object:case Array:e=e==null?e:JSON.stringify(e)}return e},fromAttribute(e,t){let n=e;switch(t){case Boolean:n=e!==null;break;case Number:n=e===null?null:Number(e);break;case Object:case Array:try{n=JSON.parse(e)}catch{n=null}}return n}},_=(e,t)=>!ee(e,t),v={attribute:!0,type:String,converter:g,reflect:!1,useDefault:!1,hasChanged:_},Symbol.metadata??=Symbol(`metadata`),p.litPropertyMetadata??=new WeakMap,y=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??=[]).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=v){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){let n=Symbol(),r=this.getPropertyDescriptor(e,n,t);r!==void 0&&te(this.prototype,e,r)}}static getPropertyDescriptor(e,t,n){let{get:r,set:i}=ne(this.prototype,e)??{get(){return this[t]},set(e){this[t]=e}};return{get:r,set(t){let a=r?.call(this);i?.call(this,t),this.requestUpdate(e,a,n)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??v}static _$Ei(){if(this.hasOwnProperty(h(`elementProperties`)))return;let e=f(this);e.finalize(),e.l!==void 0&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(h(`finalized`)))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(h(`properties`))){let e=this.properties,t=[...re(e),...ie(e)];for(let n of t)this.createProperty(n,e[n])}let e=this[Symbol.metadata];if(e!==null){let t=litPropertyMetadata.get(e);if(t!==void 0)for(let[e,n]of t)this.elementProperties.set(e,n)}this._$Eh=new Map;for(let[e,t]of this.elementProperties){let n=this._$Eu(e,t);n!==void 0&&this._$Eh.set(n,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){let t=[];if(Array.isArray(e)){let n=new Set(e.flat(1/0).reverse());for(let e of n)t.unshift(u(e))}else e!==void 0&&t.push(u(e));return t}static _$Eu(e,t){let n=t.attribute;return!1===n?void 0:typeof n==`string`?n:typeof e==`string`?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??=new Set).add(e),this.renderRoot!==void 0&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){let e=new Map,t=this.constructor.elementProperties;for(let n of t.keys())this.hasOwnProperty(n)&&(e.set(n,this[n]),delete this[n]);e.size>0&&(this._$Ep=e)}createRenderRoot(){let e=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return l(e,this.constructor.elementStyles),e}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,n){this._$AK(e,n)}_$ET(e,t){let n=this.constructor.elementProperties.get(e),r=this.constructor._$Eu(e,n);if(r!==void 0&&!0===n.reflect){let i=(n.converter?.toAttribute===void 0?g:n.converter).toAttribute(t,n.type);this._$Em=e,i==null?this.removeAttribute(r):this.setAttribute(r,i),this._$Em=null}}_$AK(e,t){let n=this.constructor,r=n._$Eh.get(e);if(r!==void 0&&this._$Em!==r){let e=n.getPropertyOptions(r),i=typeof e.converter==`function`?{fromAttribute:e.converter}:e.converter?.fromAttribute===void 0?g:e.converter;this._$Em=r;let a=i.fromAttribute(t,e.type);this[r]=a??this._$Ej?.get(r)??a,this._$Em=null}}requestUpdate(e,t,n,r=!1,i){if(e!==void 0){let a=this.constructor;if(!1===r&&(i=this[e]),n??=a.getPropertyOptions(e),!((n.hasChanged??_)(i,t)||n.useDefault&&n.reflect&&i===this._$Ej?.get(e)&&!this.hasAttribute(a._$Eu(e,n))))return;this.C(e,t,n)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(e,t,{useDefault:n,reflect:r,wrapped:i},a){n&&!(this._$Ej??=new Map).has(e)&&(this._$Ej.set(e,a??t??this[e]),!0!==i||a!==void 0)||(this._$AL.has(e)||(this.hasUpdated||n||(t=void 0),this._$AL.set(e,t)),!0===r&&this._$Em!==e&&(this._$Eq??=new Set).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let e=this.scheduleUpdate();return e!=null&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[e,t]of this._$Ep)this[e]=t;this._$Ep=void 0}let e=this.constructor.elementProperties;if(e.size>0)for(let[t,n]of e){let{wrapped:e}=n,r=this[t];!0!==e||this._$AL.has(t)||r===void 0||this.C(t,void 0,n,r)}}let e=!1,t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),this._$EO?.forEach(e=>e.hostUpdate?.()),this.update(t)):this._$EM()}catch(t){throw e=!1,this._$EM(),t}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(e){}firstUpdated(e){}},y.elementStyles=[],y.shadowRootOptions={mode:`open`},y[h(`elementProperties`)]=new Map,y[h(`finalized`)]=new Map,oe?.({ReactiveElement:y}),(p.reactiveElementVersions??=[]).push(`2.1.2`)}));function se(e,t){if(!M(e)||!e.hasOwnProperty(`raw`))throw Error(`invalid template strings array`);return T===void 0?t:T.createHTML(t)}function x(e,t,n=e,r){if(t===U)return t;let i=r===void 0?n._$Cl:n._$Co?.[r],a=j(t)?void 0:t._$litDirective$;return i?.constructor!==a&&(i?._$AO?.(!1),a===void 0?i=void 0:(i=new a(e),i._$AT(e,n,r)),r===void 0?n._$Cl=i:(n._$Co??=[])[r]=i),i!==void 0&&(t=x(e,i._$AS(e,t.values),i,r)),t}var S,C,w,T,E,D,O,ce,k,A,j,M,le,N,P,F,I,L,R,z,B,V,H,ue,U,W,G,K,de,q,J,Y,X,fe,pe,me,he,ge,_e,Z=e((()=>{S=globalThis,C=e=>e,w=S.trustedTypes,T=w?w.createPolicy(`lit-html`,{createHTML:e=>e}):void 0,E=`$lit$`,D=`lit$${Math.random().toFixed(9).slice(2)}$`,O=`?`+D,ce=`<${O}>`,k=document,A=()=>k.createComment(``),j=e=>e===null||typeof e!=`object`&&typeof e!=`function`,M=Array.isArray,le=e=>M(e)||typeof e?.[Symbol.iterator]==`function`,N=`[ 	
\f\r]`,P=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,F=/-->/g,I=/>/g,L=RegExp(`>|${N}(?:([^\\s"'>=/]+)(${N}*=${N}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,`g`),R=/'/g,z=/"/g,B=/^(?:script|style|textarea|title)$/i,V=e=>(t,...n)=>({_$litType$:e,strings:t,values:n}),H=V(1),ue=V(2),V(3),U=Symbol.for(`lit-noChange`),W=Symbol.for(`lit-nothing`),G=new WeakMap,K=k.createTreeWalker(k,129),de=(e,t)=>{let n=e.length-1,r=[],i,a=t===2?`<svg>`:t===3?`<math>`:``,o=P;for(let t=0;t<n;t++){let n=e[t],s,c,l=-1,u=0;for(;u<n.length&&(o.lastIndex=u,c=o.exec(n),c!==null);)u=o.lastIndex,o===P?c[1]===`!--`?o=F:c[1]===void 0?c[2]===void 0?c[3]!==void 0&&(o=L):(B.test(c[2])&&(i=RegExp(`</`+c[2],`g`)),o=L):o=I:o===L?c[0]===`>`?(o=i??P,l=-1):c[1]===void 0?l=-2:(l=o.lastIndex-c[2].length,s=c[1],o=c[3]===void 0?L:c[3]===`"`?z:R):o===z||o===R?o=L:o===F||o===I?o=P:(o=L,i=void 0);let d=o===L&&e[t+1].startsWith(`/>`)?` `:``;a+=o===P?n+ce:l>=0?(r.push(s),n.slice(0,l)+E+n.slice(l)+D+d):n+D+(l===-2?t:d)}return[se(e,a+(e[n]||`<?>`)+(t===2?`</svg>`:t===3?`</math>`:``)),r]},q=class e{constructor({strings:t,_$litType$:n},r){let i;this.parts=[];let a=0,o=0,s=t.length-1,c=this.parts,[l,u]=de(t,n);if(this.el=e.createElement(l,r),K.currentNode=this.el.content,n===2||n===3){let e=this.el.content.firstChild;e.replaceWith(...e.childNodes)}for(;(i=K.nextNode())!==null&&c.length<s;){if(i.nodeType===1){if(i.hasAttributes())for(let e of i.getAttributeNames())if(e.endsWith(E)){let t=u[o++],n=i.getAttribute(e).split(D),r=/([.?@])?(.*)/.exec(t);c.push({type:1,index:a,name:r[2],strings:n,ctor:r[1]===`.`?fe:r[1]===`?`?pe:r[1]===`@`?me:X}),i.removeAttribute(e)}else e.startsWith(D)&&(c.push({type:6,index:a}),i.removeAttribute(e));if(B.test(i.tagName)){let e=i.textContent.split(D),t=e.length-1;if(t>0){i.textContent=w?w.emptyScript:``;for(let n=0;n<t;n++)i.append(e[n],A()),K.nextNode(),c.push({type:2,index:++a});i.append(e[t],A())}}}else if(i.nodeType===8){if(i.data===O)c.push({type:2,index:a});else{let e=-1;for(;(e=i.data.indexOf(D,e+1))!==-1;)c.push({type:7,index:a}),e+=D.length-1}}a++}}static createElement(e,t){let n=k.createElement(`template`);return n.innerHTML=e,n}},J=class{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){let{el:{content:t},parts:n}=this._$AD,r=(e?.creationScope??k).importNode(t,!0);K.currentNode=r;let i=K.nextNode(),a=0,o=0,s=n[0];for(;s!==void 0;){if(a===s.index){let t;s.type===2?t=new Y(i,i.nextSibling,this,e):s.type===1?t=new s.ctor(i,s.name,s.strings,this,e):s.type===6&&(t=new he(i,this,e)),this._$AV.push(t),s=n[++o]}a!==s?.index&&(i=K.nextNode(),a++)}return K.currentNode=k,r}p(e){let t=0;for(let n of this._$AV)n!==void 0&&(n.strings===void 0?n._$AI(e[t]):(n._$AI(e,n,t),t+=n.strings.length-2)),t++}},Y=class e{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,n,r){this.type=2,this._$AH=W,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=n,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode,t=this._$AM;return t!==void 0&&e?.nodeType===11&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=x(this,e,t),j(e)?e===W||e==null||e===``?(this._$AH!==W&&this._$AR(),this._$AH=W):e!==this._$AH&&e!==U&&this._(e):e._$litType$===void 0?e.nodeType===void 0?le(e)?this.k(e):this._(e):this.T(e):this.$(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==W&&j(this._$AH)?this._$AA.nextSibling.data=e:this.T(k.createTextNode(e)),this._$AH=e}$(e){let{values:t,_$litType$:n}=e,r=typeof n==`number`?this._$AC(e):(n.el===void 0&&(n.el=q.createElement(se(n.h,n.h[0]),this.options)),n);if(this._$AH?._$AD===r)this._$AH.p(t);else{let e=new J(r,this),n=e.u(this.options);e.p(t),this.T(n),this._$AH=e}}_$AC(e){let t=G.get(e.strings);return t===void 0&&G.set(e.strings,t=new q(e)),t}k(t){M(this._$AH)||(this._$AH=[],this._$AR());let n=this._$AH,r,i=0;for(let a of t)i===n.length?n.push(r=new e(this.O(A()),this.O(A()),this,this.options)):r=n[i],r._$AI(a),i++;i<n.length&&(this._$AR(r&&r._$AB.nextSibling,i),n.length=i)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){let t=C(e).nextSibling;C(e).remove(),e=t}}setConnected(e){this._$AM===void 0&&(this._$Cv=e,this._$AP?.(e))}},X=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,n,r,i){this.type=1,this._$AH=W,this._$AN=void 0,this.element=e,this.name=t,this._$AM=r,this.options=i,n.length>2||n[0]!==``||n[1]!==``?(this._$AH=Array(n.length-1).fill(new String),this.strings=n):this._$AH=W}_$AI(e,t=this,n,r){let i=this.strings,a=!1;if(i===void 0)e=x(this,e,t,0),a=!j(e)||e!==this._$AH&&e!==U,a&&(this._$AH=e);else{let r=e,o,s;for(e=i[0],o=0;o<i.length-1;o++)s=x(this,r[n+o],t,o),s===U&&(s=this._$AH[o]),a||=!j(s)||s!==this._$AH[o],s===W?e=W:e!==W&&(e+=(s??``)+i[o+1]),this._$AH[o]=s}a&&!r&&this.j(e)}j(e){e===W?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??``)}},fe=class extends X{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===W?void 0:e}},pe=class extends X{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==W)}},me=class extends X{constructor(e,t,n,r,i){super(e,t,n,r,i),this.type=5}_$AI(e,t=this){if((e=x(this,e,t,0)??W)===U)return;let n=this._$AH,r=e===W&&n!==W||e.capture!==n.capture||e.once!==n.once||e.passive!==n.passive,i=e!==W&&(n===W||r);r&&this.element.removeEventListener(this.name,this,n),i&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){typeof this._$AH==`function`?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}},he=class{constructor(e,t,n){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=n}get _$AU(){return this._$AM._$AU}_$AI(e){x(this,e)}},ge=S.litHtmlPolyfillSupport,ge?.(q,Y),(S.litHtmlVersions??=[]).push(`3.3.3`),_e=(e,t,n)=>{let r=n?.renderBefore??t,i=r._$litPart$;if(i===void 0){let e=n?.renderBefore??null;r._$litPart$=i=new Y(t.insertBefore(A(),e),e,void 0,n??{})}return i._$AI(e),i}})),Q,$,ve,ye=e((()=>{b(),b(),Z(),Z(),Q=globalThis,$=class extends y{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let e=super.createRenderRoot();return this.renderOptions.renderBefore??=e.firstChild,e}update(e){let t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=_e(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return U}},$._$litElement$=!0,$.finalized=!0,Q.litElementHydrateSupport?.({LitElement:$}),ve=Q.litElementPolyfillSupport,ve?.({LitElement:$}),(Q.litElementVersions??=[]).push(`4.2.2`)})),be=e((()=>{})),xe=e((()=>{b(),Z(),ye(),be()}));function Se(){return{lock:null,row:0,rowAt:0,good:{}}}function Ce(e){e.lock=null,e.row=0,e.rowAt=0,e.good={}}function we(e,t,n=Date.now()){if(t.lock!==void 0)e.lock=t.lock,e.row=t.row||0,e.rowAt=n;else if(t.col!==void 0&&t.dist!==void 0&&t.dist<190){let r=e.good[t.col],i=r&&n-r.ts<600?r.value+.4*(t.dist-r.value):t.dist;e.good[t.col]={value:i,ts:n}}}function Te(e){return e<60?0:e<100?1:e<140?2:e<190?3:0}function Ee(e,t=Date.now()){let n=n=>{let r=e.good[n];return r&&t-r.ts<=Oe?r:null},r=null;if(e.lock!==null){if(e.lock<0)return null;r=e.lock}else for(let e of[0,1,2]){let t=n(e);t&&(r===null||t.value<n(r).value)&&(r=e)}if(r===null)return null;let i=n(r);if(!i)return null;let a=i.value,o=e.lock!==null&&e.row>=1&&e.row<=3&&t-e.rowAt<=ke?e.row:Te(a);if(o>=1){let[e,t]=De[o];a=Math.min(Math.max(a,e),t-.01)}return{lane:r,row:o,dist:a,deadzone:i.value<60}}var De,Oe,ke,Ae=e((()=>{De={1:[60,100],2:[100,140],3:[140,190]},Oe=1500,ke=1500})),je=t((()=>{xe(),Ae();var e=[0,1,2],t=2500,n=60,r=10,i=Math.ceil(130/r),a=60;function o(e){return e<60?0:e<100?1:e<140?2:e<190?3:0}function s(e){return o(e+.1)}var l={0:`#7a1f1f`,1:`#1f3a5f`,2:`#1f5f3a`,3:`#5f4a1f`},u=class extends ${static properties={lastSeen:{type:Object,state:!0},distances:{type:Object,state:!0},deadzone:{type:Boolean,state:!0},connected:{type:Boolean,state:!0}};static styles=c`
    :host {
      display: block;
      font-family: var(--font-sans);
      display: flex;
      justify-content: center;
      margin: 0 auto;
      align-items: center;
      text-align: center;
    }

    .shell-container {
      position: relative;
      display: flex;
      flex-direction: row;
      width: fit-content;
      padding: 0px;
      justify-content: center;
      align-items: center;
      box-sizing: border-box;
    }

    .shell-inner {
      width: 100%;
      display: flex;
      margin: 0 auto;
      padding: 0px;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
    }

    .status-row {
      display: flex;
      gap: 6px;
      margin: 0 auto;
      margin-bottom: 10px;
      justify-content: center;
      flex-wrap: wrap;
      width: 100%;
      max-width: 350px;
    }

    .status-pill {
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 2px 12px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }

    .dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #ccc;
      flex-shrink: 0;
    }

    .dot.online {
      background: #2ecc71;
      box-shadow: 0 0 6px #2ecc71;
    }

    .dot.offline {
      background: #e74c3c;
    }

    .deadzone-banner {
      background: #e74c3c;
      color: white;
      padding: 8px 14px;
      border-radius: 8px;
      margin-bottom: 14px;
      font-weight: 700;
      display: inline-block;
      width: 100%;
      max-width: 28rem;
      box-sizing: border-box;
      text-align: center;
    }

    .board-wrap {
      position: relative;
      width: 100%;
      max-width: 28rem;
      border-radius: 20px;
      background: var(--game-board);
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
      padding: 14px;
      box-sizing: border-box;
    }

    .legend {
      display: flex;
      gap: 12px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 700;
      color: var(--foreground);
    }

    .legend-swatch {
      width: 12px;
      height: 12px;
      border-radius: 3px;
    }

    .board {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }

    .row-labels {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 28px;
    }

    .row-label {
      height: 20px;
      display: flex;
      align-items: center;
      font-size: 11px;
      font-weight: 700;
      color: var(--foreground);
      white-space: nowrap;
    }

    .matrix-wrapper {
      position: relative;
      flex: 1;
    }

    .col-headers {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      margin-bottom: 6px;
    }

    .col-header {
      text-align: center;
      font-weight: 800;
      font-size: 14px;
      color: var(--foreground);
    }

    .matrix {
      position: relative; /* the player dot is positioned inside the grid itself */
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      grid-auto-rows: 20px;
      gap: 4px;
    }

    .square {
      border-radius: 4px;
      opacity: 0.55;
    }

    .square.occupied {
      opacity: 1;
      box-shadow: inset 0 0 0 2px #ffcc00;
    }

    .player-dot {
      position: absolute;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #ff3b3b;
      box-shadow: 0 0 14px #ff3b3b;
      transform: translate(-50%, -50%);
      transition:
        left 0.06s linear,
        top 0.06s linear;
      pointer-events: none;
      z-index: 5;
    }

    .player-dot.alarm {
      background: #ffcc00;
      box-shadow: 0 0 18px #ffcc00;
      animation: pulse 0.6s infinite alternate;
    }

    @keyframes pulse {
      from {
        transform: translate(-50%, -50%) scale(1);
      }
      to {
        transform: translate(-50%, -50%) scale(1.3);
      }
    }
  `;constructor(){super(),this.lastSeen={},this.distances={},this.deadzone=!1,this.connected=!1,this._player=Se(),this._ws=null,this._staleCheckTimer=null}connectedCallback(){super.connectedCallback(),this._initWebSocket(),this._staleCheckTimer=setInterval(()=>this.requestUpdate(),200)}disconnectedCallback(){super.disconnectedCallback(),this._ws&&this._ws.close(),this._staleCheckTimer&&clearInterval(this._staleCheckTimer)}_initWebSocket(){this._ws=new WebSocket(`ws://192.168.4.1:8080`),this._ws.onopen=()=>{this.connected=!0},this._ws.onmessage=e=>{try{let t=JSON.parse(e.data);if(we(this._player,t),t.deadzone!==void 0){this.deadzone=t.deadzone;return}t.col!==void 0&&(this.lastSeen={...this.lastSeen,[t.col]:Date.now()},t.dist!==void 0&&(this.distances={...this.distances,[t.col]:{value:t.dist,ts:Date.now()}}))}catch(e){console.error(`Sensor map: failed to parse message`,e)}},this._ws.onclose=()=>{this.connected=!1,Ce(this._player),setTimeout(()=>this._initWebSocket(),3e3)}}_isColumnActive(e){let n=this.lastSeen[e];return n&&Date.now()-n<t}_getActivePosition(){let e=Ee(this._player);return e?{col:e.lane,value:e.dist,deadzone:e.deadzone}:null}render(){let t=this._getActivePosition(),o=Array.from({length:i},(e,t)=>t);return H`
      <div class="shell-container">
        <div class="shell-inner">
          <h3>Sensor Map &amp; Calibration</h3>

          ${this.deadzone?H`<div class="deadzone-banner">
                ⚠ Player in dead-zone (&lt; ${a}cm)
              </div>`:null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot ${this.connected?`online`:`offline`}"></span>
              WS ${this.connected?`connected`:`disconnected`}
            </div>
            ${e.map(e=>H`
                <div class="status-pill">
                  <span
                    class="dot ${this._isColumnActive(e)?`online`:`offline`}"
                  ></span>
                  Lane ${e}
                  ${this._isColumnActive(e)?`${this.distances[e]?.value.toFixed(1)??`-`}cm`:`offline`}
                </div>
              `)}
          </div>

          <div class="board-wrap">
            <div class="legend">
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${l[1]}"
                ></span>
                Zone 1 (60-100cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${l[2]}"
                ></span>
                Zone 2 (100-140cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${l[3]}"
                ></span>
                Zone 3 (140-190cm)
              </div>
            </div>

            <div class="board">
              <div class="row-labels">
                ${o.map(e=>{let t=n+e*r,i=t+r;return H`<div class="row-label">${t}-${i}cm</div>`})}
              </div>

              <div class="matrix-wrapper">
                <div class="col-headers">
                  ${e.map(e=>H`<div class="col-header">Lane ${e}</div>`)}
                </div>

                <div class="matrix">
                  ${o.map(i=>{let a=s(n+i*r);return e.map(e=>{let o=t&&t.col===e&&Math.floor((t.value-n)/r)===i;return H`
                        <div
                          class="square ${o?`occupied`:``}"
                          style="background:${l[a]}"
                        ></div>
                      `})})}
                  ${t?this._renderPlayerDot(t):null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `}_renderPlayerDot(e){let t=Math.min(12,Math.max(0,Math.floor((e.value-n)/r))),i=`calc((100% - 8px) / 3 * ${e.col+.5} + ${e.col*4}px)`,a=t*24+10;return H`
      <div
        class="player-dot ${e.deadzone?`alarm`:``}"
        style="left: ${i}; top: ${a}px;"
      ></div>
    `}};customElements.define(`sensor-map`,u)}));export{Ce as a,$ as c,Z as d,ue as f,e as g,t as h,Ae as i,ye as l,d as m,Se as n,Ee as o,c as p,we as r,xe as s,je as t,H as u};