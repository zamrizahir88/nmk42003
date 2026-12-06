/* NMK42003 mini project: moves the groups' weekly supporting documents (block diagrams, flow charts, circuit drawings,
   photos) into the lecturer's Google Drive. A group attaches them to its weekly logbook on project.html; each file is
   saved in Firestore (uploads/{id} with kind "pj", in parts). This file is a THIRD file in the same Apps Script project
   as notices.gs: its 5-minute timer calls projectDoc() for every upload, so there is no extra timer and no extra reading
   of Firestore while nobody uploads.

   For each document it: waits until all its parts have arrived, checks the logbook entry still lists it, saves it in
   "NMK42003 Mini Project Documents / G03 - <title>" as "W10 G03 - <matric> - <file name>", puts the Drive link on the
   entry (files.f<id>.url) and deletes the parts from Firestore. A document a group removed (kind "pjdel") is moved to the
   Drive bin. An upload that never finished (a phone lost its signal) is deleted after a day.

   Set up once, signed in as the owner of the Firebase project (the same account as notices.gs):
   1. script.google.com > open "NMK42003 Absence Documents".
   2. Replace Code.gs (notices.gs) with the new apps-script/notices.gs: it now hands mini project documents to this file.
   3. File + > Script, name it "pjdocs", and replace everything in it with this file. Save.
   4. Choose "setupProjectDocs" at the top and press Run; allow access if asked. It makes the Drive folder and says its name.
   Nothing else: the existing 5-minute timer does the rest. */

const PJ_ROOT_NAME = "NMK42003 Mini Project Documents";

function setupProjectDocs() {
  const root = pjRoot();
  Logger.log("Ready: mini project documents go into '" + root.getName() + "' in your Drive: " + root.getUrl());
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
      const k = "files." + key;
      api("patch", entryPath + "?updateMask.fieldPaths=" + k + ".url&updateMask.fieldPaths=" + k + ".did&updateMask.fieldPaths=" + k + ".dn",
        { fields: { files: { mapValue: { fields: { [key]: { mapValue: { fields: { url: { stringValue: file.getUrl() }, did: { stringValue: file.getId() }, dn: { stringValue: name } } } } } } } } });
    }
    pjDropUpload(id, parts);   // moved, or removed by the group before it was moved
  } catch (err) {
    Logger.log("Mini project document " + id + ": " + err);
  }
  return true;
}
