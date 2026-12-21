import {run} from '../lib/invoice-runtime.mjs';
export default (req,context)=>{
  const action=new URL(req.url).searchParams.get('action');
  if(action!=='start'&&action!=='send')return new Response(JSON.stringify({error:'Invalid request action.'}),{status:400,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  return run(action,req,context);
};
export const config={path:'/api/apparel/invoice/request',rateLimit:{windowLimit:10,windowSize:180,aggregateBy:['ip']}};
