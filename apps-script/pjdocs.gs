/* NMK42003 mini project: moves the groups' weekly supporting documents (block diagrams, flow charts, circuit drawings,
   photos) into the lecturer's Google Drive. A group attaches them to its weekly logbook on project.html; each file is
   saved in Firestore (uploads/{id} with kind "pj", in parts). This file is a THIRD file in the same Apps Script project
   as notices.gs: its 5-minute timer calls projectDoc() for every upload, so there is no extra timer and no extra reading
   of Firestore while nobody uploads.

   For each document it: waits until all its parts have arrived, checks the logbook entry still lists it, saves it in
   "NMK42003 Mini Project Documents / G03 - <title>" as "W10 G03 - <matric> - <file name>", puts the Drive link on the
   entry (files.f<id>.url) and deletes the parts from Firestore. A document a group removed (kind "pjdel") is moved to the
   Drive bin. An upload that never finished (a phone lost its signal) is deleted after a day.

   Sharing: each group's folder is shared, view only, with that group's own members (their studentmail addresses from the
   class list), so all members can open every document; other groups can't. It is checked again at each upload: a new member
   is added, and one who left the group is removed. Access you gave somebody by hand is never touched. Google sends each
   student one email when a folder is shared with them.

   Set up once, signed in as the owner of the Firebase project (the same account as notices.gs):
   1. script.google.com > open "NMK42003 Absence Documents".
   2. Replace Code.gs (notices.gs) with the new apps-script/notices.gs: it now hands mini project documents to this file.
   3. File + > Script, name it "pjdocs", and replace everything in it with this file. Save.
   4. To try it first: choose "shareTestGroup" and press Run. It shares only group G01's folder (change PJ_TEST_GROUP below
      for another group). Ask one of its members to open a document, then go on.
   5. Choose "setupProjectDocs" at the top and press Run; allow access if asked. It makes the Drive folder, shares
      the folders that already exist with their groups, and lists who was added. Run it again after changing a student's
      studentmail address on the website.
   Nothing else: the existing 5-minute timer does the rest. */

const PJ_ROOT_NAME = "NMK42003 Mini Project Documents";
const PJ_TEST_GROUP = 1;   // the group number shareTestGroup() tries first

function setupProjectDocs() {
  const root = pjRoot();
  Logger.log("Ready: mini project documents go into '" + root.getName() + "' in your Drive: " + root.getUrl());
  shareProjectFolders();
}

// try it with one group first: the members of group PJ_TEST_GROUP, nobody else
function shareTestGroup() { shareProjectFolders(PJ_TEST_GROUP); }

// the folders that already exist: shared with their groups (safe to run again)
function shareProjectFolders(only) {
  const props = PropertiesService.getScriptProperties(), mail = pjMails(true);
  let token = "", done = 0, bad = 0;
  do {
    const page = api("get", "pgroups?pageSize=100" + (token ? "&pageToken=" + encodeURIComponent(token) : "")) || {};
    (page.documents || []).forEach((g) => {
      const gid = idOf(g), id = props.getProperty("PJ_G_" + gid);
      if (typeof only === "number" && Number(str(g.fields || {}, "no")) !== only) return;
      if (!id) return;   // no document yet: the folder is made, and shared, at the first upload
      const r = pjShare(gid, g, mail);
      if (r.ok) { done++; pjMarkShared(gid); } else bad++;
      Logger.log((r.ok ? "Shared: " : "NOT complete: ") + r.folder + " with " + (r.now.join(", ") || "nobody") + (r.failed.length ? ". Could not add: " + r.failed.join("; ") : ""));
    });
    token = page.nextPageToken || "";
  } while (token);
  Logger.log("Finished: " + done + " group folders shared with their members" + (bad ? ", " + bad + " need a look (see above)." : "."));
}

// matric number → studentmail address, from the class list; kept in the script so an upload needn't read the list again
function pjMails(fresh) {
  const props = PropertiesService.getScriptProperties(), old = props.getProperty("PJ_MAIL");
  if (old && !fresh) return JSON.parse(old);
  const out = {};
  let token = "";
  do {
    const page = api("get", "roster?pageSize=300&mask.fieldPaths=matric" + (token ? "&pageToken=" + encodeURIComponent(token) : "")) || {};
    (page.documents || []).forEach((d) => { const m = str(d.fields || {}, "matric"); if (m) out[m] = decodeURIComponent(idOf(d)).toLowerCase(); });
    token = page.nextPageToken || "";
  } while (token);
  props.setProperty("PJ_MAIL", JSON.stringify(out));
  return out;
}

// Shares a group's folder with its present members, view only, and takes away the access this script gave to a member who left.
function pjShare(gid, group, mail) {
  const props = PropertiesService.getScriptProperties(), key = "PJ_S_" + gid, folder = DriveApp.getFolderById(props.getProperty("PJ_G_" + gid));
  const f = (group && group.fields) || {}, ms = ((f.memberM && f.memberM.arrayValue && f.memberM.arrayValue.values) || []).map((v) => String(v.stringValue || v.integerValue || "")).filter(String);
  const before = JSON.parse(props.getProperty(key) || "[]"), now = [], failed = [];
  let list = mail || pjMails();
  if (ms.some((m) => !list[m])) list = pjMails(true);   // a student added to the class list since
  ms.forEach((m) => {
    const em = list[m];
    if (!em) { failed.push(m + " (not on the class list)"); return; }
    if (before.indexOf(em) >= 0) { now.push(em); return; }
    try { folder.addViewer(em); now.push(em); } catch (e) { failed.push(em + " (" + String(e.message || e).slice(0, 120) + ")"); }
  });
  if (ms.length) before.forEach((em) => {
    if (now.indexOf(em) >= 0) return;
    try { folder.removeViewer(em); } catch (e) { now.push(em); failed.push(em + " (could not be removed)"); }
  });
  props.setProperty(key, JSON.stringify(now));
  return { ok: ms.length > 0 && !failed.length, folder: folder.getName(), now: now, failed: failed };
}

// tells the website that the group can open the documents already saved (files.<key>.sh)
function pjMarkShared(gid) {
  for (let w = 10; w <= 14; w++) {
    const path = "plog/" + encodeURIComponent(gid + "_w" + w), e = api("get", path), files = e && e.fields && e.fields.files && e.fields.files.mapValue && e.fields.files.mapValue.fields;
    if (!files) continue;
    Object.keys(files).forEach((k) => {
      const x = (files[k].mapValue && files[k].mapValue.fields) || {};
      if (!str(x, "url") || (x.sh && x.sh.booleanValue)) return;
      api("patch", path + "?updateMask.fieldPaths=files." + k + ".sh&currentDocument.exists=true", { fields: { files: { mapValue: { fields: { [k]: { mapValue: { fields: { sh: { booleanValue: true } } } } } } } } });
    });
  }
}

function pjRoot() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("PJ_ROOT");
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* made again below */ } }
  const f = DriveApp.createFolder(PJ_ROOT_NAME);
  props.setProperty("PJ_ROOT", f.getId());
  return f;
}

function pjClean(s) { return String(s || "").replace(/[\\/:*?"<>|#%]+/g, " ").replace(/\s+/g, " ").trim(); }

// one folder per group, "G03 - Smart DC Energy Meter"
function pjGroupFolder(gid, gno, title) {
  const props = PropertiesService.getScriptProperties(), key = "PJ_G_" + gid, id = props.getProperty(key);
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* made again below */ } }
  const tag = gno ? "G" + ("0" + gno).slice(-2) : "Group " + gid.slice(0, 6);
  const f = pjRoot().createFolder(pjClean(tag + (title ? " - " + title : "")).slice(0, 120));
  props.setProperty(key, f.getId());
  return f;
}

function pjParts(id) {
  let out = [], token = "";
  do {   // small pages: a part is up to 900 KB
    const page = api("get", "uploads/" + id + "/parts?pageSize=4" + (token ? "&pageToken=" + encodeURIComponent(token) : "")) || {};
    out = out.concat(page.documents || []);
    token = page.nextPageToken || "";
  } while (token);
  return out.sort((a, b) => (idOf(a) < idOf(b) ? -1 : 1));
}

function pjDropUpload(id, parts) {
  (parts || pjParts(id)).forEach((p) => api("delete", "uploads/" + id + "/parts/" + idOf(p)));
  api("delete", "uploads/" + id);
}

// Called by moveDocuments (notices.gs) for each upload. Returns true when the upload was a mini project one.
function projectDoc(doc) {
  const f = doc.fields || {}, kind = str(f, "kind"), id = idOf(doc);
  if (kind !== "pj" && kind !== "pjdel") return false;
  try {
    if (kind === "pjdel") {   // a document the group removed: into the Drive bin
      const did = str(f, "did");
      if (did) { try { DriveApp.getFileById(did).setTrashed(true); } catch (e) { /* already gone */ } }
      api("delete", "uploads/" + id);
      return true;
    }
    const parts = pjParts(id), want = Number(str(f, "parts")) || 0;
    if (parts.length < want) {   // still arriving; after a day it never will
      const at = f.at && f.at.timestampValue ? Date.parse(f.at.timestampValue) : 0;
      if (at && Date.now() - at > 24 * 3600000) pjDropUpload(id, parts);
      return true;
    }
    const gid = str(f, "gid"), week = str(f, "week"), key = str(f, "key"), entryPath = "plog/" + encodeURIComponent(gid + "_w" + week);
    const entry = api("get", entryPath), files = entry && entry.fields && entry.fields.files && entry.fields.files.mapValue && entry.fields.files.mapValue.fields;
    if (files && files[key]) {   // the group still lists it (not removed meanwhile)
      const data = parts.map((p) => str(p.fields || {}, "data")).join("");
      const gno = Number(str(f, "gno")) || 0, ext = str(f, "ext") || "pdf", type = str(f, "type") || "application/pdf";
      const base = pjClean(str(f, "name")).replace(/\.(pdf|jpe?g|png)$/i, "");
      const name = pjClean("W" + week + " " + (gno ? "G" + ("0" + gno).slice(-2) : "") + " - " + str(f, "matric") + " - " + base).slice(0, 150) + "." + ext;
      const file = pjGroupFolder(gid, gno, str(f, "gtitle")).createFile(Utilities.newBlob(Utilities.base64Decode(data), type, name));
      file.setDescription("Mini project logbook, week " + week + ", uploaded by " + str(f, "studentName") + " (" + str(f, "email") + "). Original file: " + str(f, "name") + ".");
      // the group's own members can open it; if sharing fails, the document is still saved and linked as before
      let sh = false;
      try { const r = pjShare(gid, api("get", "pgroups/" + encodeURIComponent(gid))); sh = r.ok; if (!r.ok) Logger.log("Sharing " + r.folder + ": " + (r.failed.join("; ") || "no members found")); }
      catch (e) { Logger.log("Sharing the folder of group " + gid + ": " + e); }
      const k = "files." + key;
      api("patch", entryPath + "?updateMask.fieldPaths=" + k + ".url&updateMask.fieldPaths=" + k + ".did&updateMask.fieldPaths=" + k + ".dn&updateMask.fieldPaths=" + k + ".sh",
        { fields: { files: { mapValue: { fields: { [key]: { mapValue: { fields: { url: { stringValue: file.getUrl() }, did: { stringValue: file.getId() }, dn: { stringValue: name }, sh: { booleanValue: sh } } } } } } } } });
    }
    pjDropUpload(id, parts);   // moved, or removed by the group before it was moved
  } catch (err) {
    Logger.log("Mini project document " + id + ": " + err);
  }
  return true;
}
