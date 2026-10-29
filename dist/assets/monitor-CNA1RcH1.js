import{c as e,f as t,h as n,p as r,s as i,t as a,u as o}from"./sensor-map-CShe2Tpw.js";var s=n((()=>{i();var n=75,a=150,s=60,c=200,l=999;function u(e,t){let r=e*Math.PI/180;return{x:n-t*Math.cos(r),y:t*Math.sin(r)}}function d(e,t){return e>=0&&e<=a&&t>=s&&t<=c}var f=7e3,p=3,m=20,h=4e3,g=60,_=2500,v=class extends e{static properties={connected:{type:Boolean,state:!0},_angle:{type:Number,state:!0},_lastSampleTs:{type:Number,state:!0}};static styles=r`
    :host {
      display: block;
      font-family: var(--font-sans);
      display: flex;
      justify-content: center;
      margin: 24px auto 0;
      align-items: center;
      text-align: center;
    }

    .shell-inner {
      width: 100%;
      display: flex;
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
      gap: 6px;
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

    .direction-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 18px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 15px;
      font-weight: 800;
      color: var(--foreground);
      margin-bottom: 12px;
    }

    .readout {
      font-size: 12px;
      color: color-mix(in srgb, var(--foreground) 60%, transparent);
      margin: -6px 0 10px;
    }

    .direction-arrow {
      font-size: 18px;
      line-height: 1;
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

    .board-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--foreground);
      margin: 0 0 10px;
      text-align: center;
    }

    svg {
      display: block;
      width: 100%;
      height: auto;
    }

    .lane-label {
      font-size: 9px;
      font-weight: 700;
      fill: color-mix(in srgb, var(--foreground) 55%, transparent);
      text-anchor: middle;
    }

    .range-ring {
      fill: none;
      stroke: color-mix(in srgb, var(--foreground) 12%, transparent);
      stroke-width: 1;
    }

    .angle-line {
      stroke: color-mix(in srgb, var(--foreground) 10%, transparent);
      stroke-width: 1;
    }

    .sweep-line {
      stroke: #2ecc71;
      stroke-width: 2;
      transition: none;
    }

    .sweep-line.stale {
      stroke: color-mix(in srgb, var(--foreground) 25%, transparent);
    }

    .origin-dot {
      fill: var(--foreground);
    }
  `;constructor(){super(),this.connected=!1,this._angle=90,this._lastSampleTs=0,this._lastDistCm=l,this._blips=[],this._angleTrail=[],this._ws=null,this._destroyed=!1,this._reconnectTimer=null,this._tickTimer=null}connectedCallback(){super.connectedCallback(),this._destroyed=!1,this._initWebSocket(),this._tickTimer=setInterval(()=>this.requestUpdate(),150)}disconnectedCallback(){super.disconnectedCallback(),this._destroyed=!0,this._tickTimer&&clearInterval(this._tickTimer),this._reconnectTimer&&clearTimeout(this._reconnectTimer),this._ws&&(this._ws.onclose=null,this._ws.close())}_initWebSocket(){this._destroyed||(this._ws=new WebSocket(`ws://192.168.4.1:8080`),this._ws.onopen=()=>{this.connected=!0},this._ws.onmessage=e=>{try{let t=JSON.parse(e.data);if(!t.radar)return;let n=t.radar.angle,r=t.radar.dist;if(typeof n!=`number`||typeof r!=`number`)return;let i=Date.now();this._angle=n,this._lastDistCm=r,this._lastSampleTs=i;let{x:a,y:o}=u(n,r),s=r<l&&r<=c,f=s&&d(a,o);s&&(this._blips.push({x:a,y:o,ts:i,inFieldHit:f}),this._blips.length>g&&this._blips.shift(),this._angleTrail.push({angle:n,ts:i})),this.requestUpdate()}catch(e){console.error(`Radar sweep: failed to parse message`,e)}},this._ws.onclose=()=>{this.connected=!1,!this._destroyed&&(this._reconnectTimer=setTimeout(()=>this._initWebSocket(),3e3))})}_isActive(){return this._lastSampleTs&&Date.now()-this._lastSampleTs<_}_computeDirection(){let e=Date.now();this._angleTrail=this._angleTrail.filter(t=>e-t.ts<=f);let t=this._angleTrail;if(!this._isActive())return{label:`Offline`,arrow:`—`};if(t.length<p)return{label:`No target`,arrow:`•`};let n=t[0].ts+(e-t[0].ts)/2,r=t.filter(e=>e.ts<n),i=t.filter(e=>e.ts>=n);if(r.length===0||i.length===0)return{label:`Tracking…`,arrow:`•`};let a=e=>e.reduce((e,t)=>e+t.angle,0)/e.length,o=a(i)-a(r);return o>m?{label:`Moving Right`,arrow:`▶`}:o<-20?{label:`Moving Left`,arrow:`◀`}:{label:`Stationary`,arrow:`●`}}render(){let e=this._computeDirection(),r=this._isActive(),i=Date.now(),a=180/c,d=(e,t)=>({sx:190+(e-n)*a,sy:192-t*a}),f=[s,100,140,c],p=[15,65,115,165],m=[{angle:40,label:`Lane 0`},{angle:90,label:`Lane 1`},{angle:140,label:`Lane 2`}],g=Math.min(this._lastDistCm>=l?c:this._lastDistCm,c),_=d(...Object.values(u(this._angle,g))),v=!r||i-this._lastSampleTs>400;return o`
      <div class="shell-inner">
        <div class="status-row">
          <div class="status-pill">
            <span class="dot ${this.connected?`online`:`offline`}"></span>
            WS ${this.connected?`connected`:`disconnected`}
          </div>
          <div class="status-pill">
            <span class="dot ${r?`online`:`offline`}"></span>
            Radar ${r?`active`:`offline`}
          </div>
        </div>

        <div class="direction-pill">
          <span class="direction-arrow">${e.arrow}</span>
          ${e.label}
        </div>
        <div class="readout">
          ${r?`Last sample: ${Math.round(this._angle)}\u00B0 \u00B7 ${this._lastDistCm>=l?`no echo`:this._lastDistCm.toFixed(0)+` cm`}`:`Waiting for radar data…`}
        </div>

        <div class="board-wrap">
          <p class="board-title">Motor Sensor Sweep</p>
          <svg viewBox="0 0 ${380} ${200}">
            ${f.map(e=>{let n=e*a;return t`<path
                class="range-ring"
                d="M ${190-n} ${192} A ${n} ${n} 0 0 1 ${190+n} ${192}"
              />`})}
            ${p.map(e=>{let n=d(...Object.values(u(e,c)));return t`<line
                class="angle-line"
                x1="${190}" y1="${192}"
                x2="${n.sx}" y2="${n.sy}"
              />`})}
            ${m.map(({angle:e,label:n})=>{let r=d(...Object.values(u(e,186)));return t`<text class="lane-label" x="${r.sx}" y="${r.sy}">${n}</text>`})}
            ${this._blips.map(e=>{let n=i-e.ts;if(n>h)return null;let r=Math.max(0,1-n/h),a=d(e.x,e.y);return e.inFieldHit?t`<circle cx="${a.sx}" cy="${a.sy}" r="5" fill="#ff3b3b" opacity="${r}" />`:t`<circle cx="${a.sx}" cy="${a.sy}" r="4" fill="none" stroke="#f5a623" stroke-width="2" opacity="${r}" />`})}
            <line
              class="sweep-line ${v?`stale`:``}"
              x1="${190}" y1="${192}"
              x2="${_.sx}" y2="${_.sy}"
            />
            <circle class="origin-dot" cx="${190}" cy="${192}" r="4" />
          </svg>
        </div>
      </div>
    `}};customElements.define(`radar-sweep`,v)}));n((()=>{a(),s()}))();