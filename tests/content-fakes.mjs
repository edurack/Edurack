// Test-only replacements. Database operations exercise real PostgreSQL.
import { registerHooks } from "node:module";
if (process.env.NODE_ENV !== "test") throw new Error("Test process only.");
const mocks = {
  "@tanstack/react-start": "export function createServerFn(){return {validator(){return this},handler(fn){return fn}}}",
  "@/lib/firebase-admin":
    'export const adminAuth={async verifyIdToken(token){if(!token)throw new Error("No login");return {uid:"fixture",admin:token==="admin"}}}',
  "@/lib/team-core":
    'export const logAdminAction=async()=>{};export const requireTeamAdmin=async(token)=>{if(token!=="admin")throw new Error("Forbidden")};',
  "@/lib/blog-content": "export const estimateReadingTimeMinutes=()=>1;",
  "@/lib/get-request": "export const getCurrentRequest=()=>null;",
  "@/lib/blog-links-server": "export const neetLinksForPost=()=>({chapters:[],topics:[]})",
  "@/lib/mongo":
    'export const getDb=async()=>({collection(name){if(name!=="profiles")throw new Error("Unexpected Mongo read");return {find(){return {toArray:async()=>[{uid:"fixture",fullName:"Student"}]}}}}})',
};
registerHooks({
  resolve(id, context, next) {
    if (Object.hasOwn(mocks, id))
      return { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(mocks[id]) };
    return next(id, context);
  },
});
