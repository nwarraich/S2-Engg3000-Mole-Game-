var e=(e,t,n)=>()=>{if(n)throw n[0];try{return e&&(t=e(e=0)),t}catch(e){throw n=[e],e}},t=(e,t)=>()=>(t||(e((t={exports:{}}).exports,t),e=null),t.exports);(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var n,r,i,a,o,s,c,l,u,d=e((()=>{n=globalThis,r=n.ShadowRoot&&(n.ShadyCSS===void 0||n.ShadyCSS.nativeShadow)&&`adoptedStyleSheets`in Document.prototype&&`replace`in CSSStyleSheet.prototype,i=Symbol(),a=new WeakMap,o=class{constructor(e,t,n){if(this._$cssResult$=!0,n!==i)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o,t=this.t;if(r&&e===void 0){let n=t!==void 0&&t.length===1;n&&(e=a.get(t)),e===void 0&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),n&&a.set(t,e))}return e}toString(){return this.cssText}},s=e=>new o(typeof e==`string`?e:e+``,void 0,i),c=(e,...t)=>{let n=e.length===1?e[0]:t.reduce((t,n,r)=>t+(e=>{if(!0===e._$cssResult$)return e.cssText;if(typeof e==`number`)return e;throw Error(`Value passed to 'css' function must be a 'css' function result: `+e+`. Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.`)})(n)+e[r+1],e[0]);return new o(n,e,i)},l=(e,t)=>{if(r)e.adoptedStyleSheets=t.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let r of t){let t=document.createElement(`style`),i=n.litNonce;i!==void 0&&t.setAttribute(`nonce`,i),t.textContent=r.cssText,e.appendChild(t)}},u=r?e=>e:e=>e instanceof CSSStyleSheet?(e=>{let t=``;for(let n of e.cssRules)t+=n.cssText;return s(t)})(e):e})),ee,f,te,ne,re,ie,p,m,h,ae,g,_,v,y,b,x=e((()=>{d(),{is:ee,defineProperty:f,getOwnPropertyDescriptor:te,getOwnPropertyNames:ne,getOwnPropertySymbols:re,getPrototypeOf:ie}=Object,p=globalThis,m=p.trustedTypes,h=m?m.emptyScript:``,ae=p.reactiveElementPolyfillSupport,g=(e,t)=>e,_={toAttribute(e,t){switch(t){case Boolean:e=e?h:null;break;case Object:case Array:e=e==null?e:JSON.stringify(e)}return e},fromAttribute(e,t){let n=e;switch(t){case Boolean:n=e!==null;break;case Number:n=e===null?null:Number(e);break;case Object:case Array:try{n=JSON.parse(e)}catch{n=null}}return n}},v=(e,t)=>!ee(e,t),y={attribute:!0,type:String,converter:_,reflect:!1,useDefault:!1,hasChanged:v},Symbol.metadata??=Symbol(`metadata`),p.litPropertyMetadata??=new WeakMap,b=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??=[]).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=y){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){let n=Symbol(),r=this.getPropertyDescriptor(e,n,t);r!==void 0&&f(this.prototype,e,r)}}static getPropertyDescriptor(e,t,n){let{get:r,set:i}=te(this.prototype,e)??{get(){return this[t]},set(e){this[t]=e}};return{get:r,set(t){let a=r?.call(this);i?.call(this,t),this.requestUpdate(e,a,n)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??y}static _$Ei(){if(this.hasOwnProperty(g(`elementProperties`)))return;let e=ie(this);e.finalize(),e.l!==void 0&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(g(`finalized`)))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(g(`properties`))){let e=this.properties,t=[...ne(e),...re(e)];for(let n of t)this.createProperty(n,e[n])}let e=this[Symbol.metadata];if(e!==null){let t=litPropertyMetadata.get(e);if(t!==void 0)for(let[e,n]of t)this.elementProperties.set(e,n)}this._$Eh=new Map;for(let[e,t]of this.elementProperties){let n=this._$Eu(e,t);n!==void 0&&this._$Eh.set(n,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){let t=[];if(Array.isArray(e)){let n=new Set(e.flat(1/0).reverse());for(let e of n)t.unshift(u(e))}else e!==void 0&&t.push(u(e));return t}static _$Eu(e,t){let n=t.attribute;return!1===n?void 0:typeof n==`string`?n:typeof e==`string`?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??=new Set).add(e),this.renderRoot!==void 0&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){let e=new Map,t=this.constructor.elementProperties;for(let n of t.keys())this.hasOwnProperty(n)&&(e.set(n,this[n]),delete this[n]);e.size>0&&(this._$Ep=e)}createRenderRoot(){let e=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return l(e,this.constructor.elementStyles),e}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,n){this._$AK(e,n)}_$ET(e,t){let n=this.constructor.elementProperties.get(e),r=this.constructor._$Eu(e,n);if(r!==void 0&&!0===n.reflect){let i=(n.converter?.toAttribute===void 0?_:n.converter).toAttribute(t,n.type);this._$Em=e,i==null?this.removeAttribute(r):this.setAttribute(r,i),this._$Em=null}}_$AK(e,t){let n=this.constructor,r=n._$Eh.get(e);if(r!==void 0&&this._$Em!==r){let e=n.getPropertyOptions(r),i=typeof e.converter==`function`?{fromAttribute:e.converter}:e.converter?.fromAttribute===void 0?_:e.converter;this._$Em=r;let a=i.fromAttribute(t,e.type);this[r]=a??this._$Ej?.get(r)??a,this._$Em=null}}requestUpdate(e,t,n,r=!1,i){if(e!==void 0){let a=this.constructor;if(!1===r&&(i=this[e]),n??=a.getPropertyOptions(e),!((n.hasChanged??v)(i,t)||n.useDefault&&n.reflect&&i===this._$Ej?.get(e)&&!this.hasAttribute(a._$Eu(e,n))))return;this.C(e,t,n)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(e,t,{useDefault:n,reflect:r,wrapped:i},a){n&&!(this._$Ej??=new Map).has(e)&&(this._$Ej.set(e,a??t??this[e]),!0!==i||a!==void 0)||(this._$AL.has(e)||(this.hasUpdated||n||(t=void 0),this._$AL.set(e,t)),!0===r&&this._$Em!==e&&(this._$Eq??=new Set).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let e=this.scheduleUpdate();return e!=null&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[e,t]of this._$Ep)this[e]=t;this._$Ep=void 0}let e=this.constructor.elementProperties;if(e.size>0)for(let[t,n]of e){let{wrapped:e}=n,r=this[t];!0!==e||this._$AL.has(t)||r===void 0||this.C(t,void 0,n,r)}}let e=!1,t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),this._$EO?.forEach(e=>e.hostUpdate?.()),this.update(t)):this._$EM()}catch(t){throw e=!1,this._$EM(),t}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(e){}firstUpdated(e){}},b.elementStyles=[],b.shadowRootOptions={mode:`open`},b[g(`elementProperties`)]=new Map,b[g(`finalized`)]=new Map,ae?.({ReactiveElement:b}),(p.reactiveElementVersions??=[]).push(`2.1.2`)}));function oe(e,t){if(!N(e)||!e.hasOwnProperty(`raw`))throw Error(`invalid template strings array`);return E===void 0?t:E.createHTML(t)}function S(e,t,n=e,r){if(t===W)return t;let i=r===void 0?n._$Cl:n._$Co?.[r],a=M(t)?void 0:t._$litDirective$;return i?.constructor!==a&&(i?._$AO?.(!1),a===void 0?i=void 0:(i=new a(e),i._$AT(e,n,r)),r===void 0?n._$Cl=i:(n._$Co??=[])[r]=i),i!==void 0&&(t=S(e,i._$AS(e,t.values),i,r)),t}var C,w,T,E,D,O,k,se,A,j,M,N,ce,P,F,I,L,R,z,B,V,H,U,W,G,K,q,le,J,ue,Y,X,de,fe,pe,me,he,ge,Z=e((()=>{C=globalThis,w=e=>e,T=C.trustedTypes,E=T?T.createPolicy(`lit-html`,{createHTML:e=>e}):void 0,D=`$lit$`,O=`lit$${Math.random().toFixed(9).slice(2)}$`,k=`?`+O,se=`<${k}>`,A=document,j=()=>A.createComment(``),M=e=>e===null||typeof e!=`object`&&typeof e!=`function`,N=Array.isArray,ce=e=>N(e)||typeof e?.[Symbol.iterator]==`function`,P=`[ 	
\f\r]`,F=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,I=/-->/g,L=/>/g,R=RegExp(`>|${P}(?:([^\\s"'>=/]+)(${P}*=${P}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,`g`),z=/'/g,B=/"/g,V=/^(?:script|style|textarea|title)$/i,H=e=>(t,...n)=>({_$litType$:e,strings:t,values:n}),U=H(1),H(2),H(3),W=Symbol.for(`lit-noChange`),G=Symbol.for(`lit-nothing`),K=new WeakMap,q=A.createTreeWalker(A,129),le=(e,t)=>{let n=e.length-1,r=[],i,a=t===2?`<svg>`:t===3?`<math>`:``,o=F;for(let t=0;t<n;t++){let n=e[t],s,c,l=-1,u=0;for(;u<n.length&&(o.lastIndex=u,c=o.exec(n),c!==null);)u=o.lastIndex,o===F?c[1]===`!--`?o=I:c[1]===void 0?c[2]===void 0?c[3]!==void 0&&(o=R):(V.test(c[2])&&(i=RegExp(`</`+c[2],`g`)),o=R):o=L:o===R?c[0]===`>`?(o=i??F,l=-1):c[1]===void 0?l=-2:(l=o.lastIndex-c[2].length,s=c[1],o=c[3]===void 0?R:c[3]===`"`?B:z):o===B||o===z?o=R:o===I||o===L?o=F:(o=R,i=void 0);let d=o===R&&e[t+1].startsWith(`/>`)?` `:``;a+=o===F?n+se:l>=0?(r.push(s),n.slice(0,l)+D+n.slice(l)+O+d):n+O+(l===-2?t:d)}return[oe(e,a+(e[n]||`<?>`)+(t===2?`</svg>`:t===3?`</math>`:``)),r]},J=class e{constructor({strings:t,_$litType$:n},r){let i;this.parts=[];let a=0,o=0,s=t.length-1,c=this.parts,[l,u]=le(t,n);if(this.el=e.createElement(l,r),q.currentNode=this.el.content,n===2||n===3){let e=this.el.content.firstChild;e.replaceWith(...e.childNodes)}for(;(i=q.nextNode())!==null&&c.length<s;){if(i.nodeType===1){if(i.hasAttributes())for(let e of i.getAttributeNames())if(e.endsWith(D)){let t=u[o++],n=i.getAttribute(e).split(O),r=/([.?@])?(.*)/.exec(t);c.push({type:1,index:a,name:r[2],strings:n,ctor:r[1]===`.`?de:r[1]===`?`?fe:r[1]===`@`?pe:X}),i.removeAttribute(e)}else e.startsWith(O)&&(c.push({type:6,index:a}),i.removeAttribute(e));if(V.test(i.tagName)){let e=i.textContent.split(O),t=e.length-1;if(t>0){i.textContent=T?T.emptyScript:``;for(let n=0;n<t;n++)i.append(e[n],j()),q.nextNode(),c.push({type:2,index:++a});i.append(e[t],j())}}}else if(i.nodeType===8)if(i.data===k)c.push({type:2,index:a});else{let e=-1;for(;(e=i.data.indexOf(O,e+1))!==-1;)c.push({type:7,index:a}),e+=O.length-1}a++}}static createElement(e,t){let n=A.createElement(`template`);return n.innerHTML=e,n}},ue=class{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){let{el:{content:t},parts:n}=this._$AD,r=(e?.creationScope??A).importNode(t,!0);q.currentNode=r;let i=q.nextNode(),a=0,o=0,s=n[0];for(;s!==void 0;){if(a===s.index){let t;s.type===2?t=new Y(i,i.nextSibling,this,e):s.type===1?t=new s.ctor(i,s.name,s.strings,this,e):s.type===6&&(t=new me(i,this,e)),this._$AV.push(t),s=n[++o]}a!==s?.index&&(i=q.nextNode(),a++)}return q.currentNode=A,r}p(e){let t=0;for(let n of this._$AV)n!==void 0&&(n.strings===void 0?n._$AI(e[t]):(n._$AI(e,n,t),t+=n.strings.length-2)),t++}},Y=class e{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,n,r){this.type=2,this._$AH=G,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=n,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode,t=this._$AM;return t!==void 0&&e?.nodeType===11&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=S(this,e,t),M(e)?e===G||e==null||e===``?(this._$AH!==G&&this._$AR(),this._$AH=G):e!==this._$AH&&e!==W&&this._(e):e._$litType$===void 0?e.nodeType===void 0?ce(e)?this.k(e):this._(e):this.T(e):this.$(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==G&&M(this._$AH)?this._$AA.nextSibling.data=e:this.T(A.createTextNode(e)),this._$AH=e}$(e){let{values:t,_$litType$:n}=e,r=typeof n==`number`?this._$AC(e):(n.el===void 0&&(n.el=J.createElement(oe(n.h,n.h[0]),this.options)),n);if(this._$AH?._$AD===r)this._$AH.p(t);else{let e=new ue(r,this),n=e.u(this.options);e.p(t),this.T(n),this._$AH=e}}_$AC(e){let t=K.get(e.strings);return t===void 0&&K.set(e.strings,t=new J(e)),t}k(t){N(this._$AH)||(this._$AH=[],this._$AR());let n=this._$AH,r,i=0;for(let a of t)i===n.length?n.push(r=new e(this.O(j()),this.O(j()),this,this.options)):r=n[i],r._$AI(a),i++;i<n.length&&(this._$AR(r&&r._$AB.nextSibling,i),n.length=i)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){let t=w(e).nextSibling;w(e).remove(),e=t}}setConnected(e){this._$AM===void 0&&(this._$Cv=e,this._$AP?.(e))}},X=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,n,r,i){this.type=1,this._$AH=G,this._$AN=void 0,this.element=e,this.name=t,this._$AM=r,this.options=i,n.length>2||n[0]!==``||n[1]!==``?(this._$AH=Array(n.length-1).fill(new String),this.strings=n):this._$AH=G}_$AI(e,t=this,n,r){let i=this.strings,a=!1;if(i===void 0)e=S(this,e,t,0),a=!M(e)||e!==this._$AH&&e!==W,a&&(this._$AH=e);else{let r=e,o,s;for(e=i[0],o=0;o<i.length-1;o++)s=S(this,r[n+o],t,o),s===W&&(s=this._$AH[o]),a||=!M(s)||s!==this._$AH[o],s===G?e=G:e!==G&&(e+=(s??``)+i[o+1]),this._$AH[o]=s}a&&!r&&this.j(e)}j(e){e===G?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??``)}},de=class extends X{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===G?void 0:e}},fe=class extends X{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==G)}},pe=class extends X{constructor(e,t,n,r,i){super(e,t,n,r,i),this.type=5}_$AI(e,t=this){if((e=S(this,e,t,0)??G)===W)return;let n=this._$AH,r=e===G&&n!==G||e.capture!==n.capture||e.once!==n.once||e.passive!==n.passive,i=e!==G&&(n===G||r);r&&this.element.removeEventListener(this.name,this,n),i&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){typeof this._$AH==`function`?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}},me=class{constructor(e,t,n){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=n}get _$AU(){return this._$AM._$AU}_$AI(e){S(this,e)}},he=C.litHtmlPolyfillSupport,he?.(J,Y),(C.litHtmlVersions??=[]).push(`3.3.3`),ge=(e,t,n)=>{let r=n?.renderBefore??t,i=r._$litPart$;if(i===void 0){let e=n?.renderBefore??null;r._$litPart$=i=new Y(t.insertBefore(j(),e),e,void 0,n??{})}return i._$AI(e),i}})),Q,$,_e,ve=e((()=>{x(),x(),Z(),Z(),Q=globalThis,$=class extends b{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let e=super.createRenderRoot();return this.renderOptions.renderBefore??=e.firstChild,e}update(e){let t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=ge(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return W}},$._$litElement$=!0,$.finalized=!0,Q.litElementHydrateSupport?.({LitElement:$}),_e=Q.litElementPolyfillSupport,_e?.({LitElement:$}),(Q.litElementVersions??=[]).push(`4.2.2`)})),ye=e((()=>{})),be=e((()=>{x(),Z(),ve(),ye()})),xe=t((()=>{be();var e=[0,1,2],t=2500,n=60,r=190,i=10,a=Math.ceil(130/i),o=60;function s(e){return e<60?0:e<100?1:e<140?2:e<190?3:0}function l(e){return s(e+.1)}var u={0:`#7a1f1f`,1:`#1f3a5f`,2:`#1f5f3a`,3:`#5f4a1f`},d=class extends ${static properties={lastSeen:{type:Object,state:!0},distances:{type:Object,state:!0},deadzone:{type:Boolean,state:!0},connected:{type:Boolean,state:!0}};static styles=c`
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
  `;constructor(){super(),this.lastSeen={},this.distances={},this.deadzone=!1,this.connected=!1,this._ws=null,this._staleCheckTimer=null}connectedCallback(){super.connectedCallback(),this._initWebSocket(),this._staleCheckTimer=setInterval(()=>this.requestUpdate(),200)}disconnectedCallback(){super.disconnectedCallback(),this._ws&&this._ws.close(),this._staleCheckTimer&&clearInterval(this._staleCheckTimer)}_initWebSocket(){this._ws=new WebSocket(`ws://192.168.4.1:8080`),this._ws.onopen=()=>{this.connected=!0},this._ws.onmessage=e=>{try{let t=JSON.parse(e.data);if(t.deadzone!==void 0){this.deadzone=t.deadzone;return}t.col!==void 0&&(this.lastSeen={...this.lastSeen,[t.col]:Date.now()},t.dist!==void 0&&(this.distances={...this.distances,[t.col]:{value:t.dist,ts:Date.now()}}))}catch(e){console.error(`Sensor map: failed to parse message`,e)}},this._ws.onclose=()=>{this.connected=!1,setTimeout(()=>this._initWebSocket(),3e3)}}_isColumnActive(e){let n=this.lastSeen[e];return n&&Date.now()-n<t}_getActivePosition(){let n=null;for(let i of e){let e=this.distances[i];e&&(Date.now()-e.ts>t||e.value>=999||e.value>r||(!n||e.value<n.value)&&(n={col:i,value:e.value}))}return n}render(){let t=this._getActivePosition(),r=Array.from({length:a},(e,t)=>t);return U`
      <div class="shell-container">
        <div class="shell-inner">
          <h3>Sensor Map &amp; Calibration</h3>

          ${this.deadzone?U`<div class="deadzone-banner">
                ⚠ Player in dead-zone (&lt; ${o}cm)
              </div>`:null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot ${this.connected?`online`:`offline`}"></span>
              WS ${this.connected?`connected`:`disconnected`}
            </div>
            ${e.map(e=>U`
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
                  style="background:${u[1]}"
                ></span>
                Zone 1 (60-100cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${u[2]}"
                ></span>
                Zone 2 (100-140cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${u[3]}"
                ></span>
                Zone 3 (140-190cm)
              </div>
            </div>

            <div class="board">
              <div class="row-labels">
                ${r.map(e=>{let t=n+e*i,r=t+i;return U`<div class="row-label">${t}-${r}cm</div>`})}
              </div>

              <div class="matrix-wrapper">
                <div class="col-headers">
                  ${e.map(e=>U`<div class="col-header">Lane ${e}</div>`)}
                </div>

                <div class="matrix">
                  ${r.map(r=>{let a=l(n+r*i);return e.map(e=>{let o=t&&t.col===e&&Math.floor((t.value-n)/i)===r;return U`
                        <div
                          class="square ${o?`occupied`:``}"
                          style="background:${u[a]}"
                        ></div>
                      `})})}
                </div>

                ${t?this._renderPlayerDot(t):null}
              </div>
            </div>
          </div>
        </div>
      </div>
    `}_renderPlayerDot(e){let t=e.col,r=Math.min(12,Math.max(0,Math.floor((e.value-n)/i))),a=100/3,s=t*a+a/2,c=r*24+10,l=e.value<o;return U`
      <div
        class="player-dot ${l?`alarm`:``}"
        style="left: ${s}%; top: ${c}px;"
      ></div>
    `}};customElements.define(`sensor-map`,d)}));export{U as a,d as c,ve as i,t as l,be as n,Z as o,$ as r,c as s,xe as t,e as u};