// Browser Gamepad API standard mapping (not raw USB/HID reports).
export const neutral=()=>[0,0,0,0,0];
export function isDualSense(p){return /dualsense|054c.*(?:0ce6|0df2)|(?:0ce6|0df2).*054c/i.test(p?.id||'');}
export function selectPad(pads,previous=null){
  const connected=Array.from(pads||[]).filter(p=>p&&p.connected!==false);
  const standard=connected.filter(p=>p.mapping==='standard');
  return standard.find(p=>isDualSense(p))||standard.find(p=>p.index===previous)||standard[0]||connected[0]||null;
}
export function readPad(p,deadzone=.35){
  if(!p||p.connected===false||p.mapping!=='standard')return {input:neutral(),pause:false};
  const b=i=>Boolean(p.buttons?.[i]?.pressed||p.buttons?.[i]?.value>.5);
  const axis=i=>Number.isFinite(p.axes?.[i])?p.axes[i]:0;
  deadzone=Number.isFinite(deadzone)?Math.max(.05,Math.min(.95,deadzone)):.35;const x=axis(0),y=axis(1),m=Math.hypot(x,y);
  // Eight directions with equal angular sectors and radial dead zone.
  let ax=0,ay=0;
  if(m>=deadzone){const a=Math.round(Math.atan2(y,x)/(Math.PI/4))*Math.PI/4;ax=Math.round(Math.cos(a));ay=Math.round(Math.sin(a));}
  if(b(14)||b(15)||b(12)||b(13)){ax=+b(15)-+b(14);ay=+b(13)-+b(12);}
  return {input:[ax,ay,+b(0),+(b(2)||b(1)),+(b(4)||b(5)||b(6)||b(7))],pause:b(9)};
}
export function mergeInput(keyboard,pad){return [keyboard[0]||pad[0],keyboard[1]||pad[1],+(keyboard[2]||pad[2]),+(keyboard[3]||pad[3]),+(keyboard[4]||pad[4])];}
