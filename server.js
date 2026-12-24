import express from "express";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createPublicLibrarySearch} from "./server/library-search.js";
import {allowChat,relayChat,chatStatus} from "./server/chat-relay.js";
const app=express();
app.disable("x-powered-by");
app.get("/api/meet-messages-status",chatStatus);
app.all("/api/meet-messages/:op",allowChat,express.json({limit:4200000}),(req,res)=>relayChat(req,res));
// Real catalogue extracted from sections/library.html during package build.
const directory = path.dirname(fileURLToPath(import.meta.url));
const libraryCatalog = JSON.parse(fs.readFileSync(path.join(directory, "library-catalog.json"), "utf8"));
const summaryDocuments = JSON.parse(fs.readFileSync(path.join(directory, "summary-text-index.json"), "utf8"));
// Public projection contains metadata and internal access gates only; never raw files or excerpts.
const publicLibrary = createPublicLibrarySearch(libraryCatalog, summaryDocuments);
const searchLibrary = publicLibrary.searchLibrary;
const searchSummaries = publicLibrary.searchSummaries;
app.get("/api/library-search", (req,res)=>{
 const query=String(req.query.q||"").slice(0,180);
 res.set("Cache-Control","no-store");
 res.json({results:searchLibrary(query,8), excerpts:searchSummaries(query,3), total:publicLibrary.total});
});

export default app;
