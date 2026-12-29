/**
 * Optional Google Apps Script Web App for sending Final Checksheet PDF attachments
 * if you prefer Gmail/Workspace relay instead of SMTP credentials.
 * Deploy as Web App -> Execute as: Me -> Who has access: Anyone.
 */
function doPost(e) {
  var payload = JSON.parse(e.postData.contents || "{}");
  var indusId = String(payload.indusId || "").trim().toUpperCase();
  if (indusId.indexOf("UG-") !== 0) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, skipped: true, reason: "Indus ID must start with UG-" })
    ).setMimeType(ContentService.MimeType.JSON);
  }

  var checkName = String((payload.checklistName || "") + " " + (payload.pdfFileName || "")).toLowerCase();
  if (!payload.isFinalApproved && (/(work\s*permit|\bptw\b|\bboq\b)/i).test(checkName)) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, skipped: true, reason: "Initial PTW/BOQ emailer disabled; only Final Approved PTW & BOQ are emailed." })
    ).setMimeType(ContentService.MimeType.JSON);
  }

  var recipients = (payload.recipients && payload.recipients.length)
    ? payload.recipients.join(",")
    : "rajendra.singh1@industowers.com,qesh.uganda@industowers.com";
  var bytes = Utilities.base64Decode(payload.pdfBase64 || "");
  var pdfBlob = Utilities.newBlob(bytes, "application/pdf", payload.pdfFileName || "Checksheet.pdf");

  MailApp.sendEmail({
    to: recipients,
    subject: payload.subject || ("Final Checksheet - " + indusId),
    htmlBody: payload.htmlBody || "Attached is the submitted checksheet PDF report.",
    attachments: [pdfBlob]
  });

  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, sentTo: recipients })
  ).setMimeType(ContentService.MimeType.JSON);
}
