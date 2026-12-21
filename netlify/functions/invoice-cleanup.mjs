import {run} from '../lib/invoice-runtime.mjs';
export default (req,context)=>run('cleanup',req,context);
export const config={schedule:'0 5 * * *'};
