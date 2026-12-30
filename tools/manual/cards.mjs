/* The five pocket quick-cards. One A4 sheet gives four cards of A6: English on page 1 and Hindi on page 2. All of them are the same, so either way of two-sided printing fits. */
import { esc, fonts, logo, pictures } from './page.mjs';

/* [English title, English text, Hindi title, Hindi text] */
const LAST = [['No internet?', 'Go on working. Entries wait and go out by themselves. Do not clear the browser data.', 'इंटरनेट नहीं है?', 'काम जारी रखें। प्रविष्टियाँ बाद में अपने आप जाती हैं। ब्राउज़र का डेटा न मिटाएँ।'], ['PIN locked or forgotten?', 'Ask Admin. Never tell your PIN to anyone.', 'PIN लॉक है या भूल गए?', 'Admin से कहें। अपना PIN किसी को न बताएँ।']];
export const CARDS = {
  hr: { file: 'BALSONS_v2027_Quick_Card_HR.pdf', title: ['HR', 'HR'], sub: ['Each day and each month', 'हर दिन और हर महीने'], rows: [
    ['Muster', 'Attendance, One day. Press P, A, HD, WO, PH or L. Enter overtime.', 'हाज़िरी', 'Attendance, One day। P, A, HD, WO, PH या L दबाएँ। ओवरटाइम भरें।'],
    ['New worker', 'Send the link from the Dashboard. Then Registrations, Review, Approve.', 'नया कर्मचारी', 'Dashboard से लिंक भेजें। फिर Registrations, Review, Approve।'],
    ['Papers', 'Certificates. Check the paper, set Verified, enter the dates.', 'कागज़', 'Certificates। कागज़ जाँचें, Verified करें, तारीखें भरें।'],
    ['Payroll', 'Finish the muster. Payroll, look at Held, then Submit to Admin.', 'वेतन', 'पहले हाज़िरी पूरी करें। Payroll में Held देखें, फिर Submit to Admin।'],
    ['Contractor bill', 'Close the period, Make a bill, Checked, send to Admin.', 'ठेकेदार का बिल', 'Close the period, Make a bill, फिर Checked, send to Admin।']] },
  gate: { file: 'BALSONS_v2027_Quick_Card_Main_Gate.pdf', title: ['Main Gate', 'मेन गेट'], sub: ['At the gate', 'गेट पर'], rows: [
    ['Material in', 'Inward. Item, quantity, sender, vehicle. Save. Tie on the QR tag.', 'सामान अंदर', 'Inward। सामान, मात्रा, भेजने वाला, गाड़ी। सहेजें। QR टैग बाँधें।'],
    ['Material out', 'Outward, then Make the challan. Print it before the vehicle leaves.', 'सामान बाहर', 'Outward, फिर Make the challan। गाड़ी जाने से पहले छापें।'],
    ['Back on a challan', 'Scan the challan. Write what came back. Save.', 'चालान पर वापसी', 'चालान स्कैन करें। जितना आया, लिखें। सहेजें।'],
    ['Worker', 'Scan the card, compare the face, Check in or Check out. Red box: stop.', 'कर्मचारी', 'कार्ड स्कैन करें, चेहरा मिलाएँ, Check in या Check out। लाल बॉक्स: रोकें।'],
    ['Visitor and vehicle', 'Mobile or number first. Check in. Mark out when they leave.', 'आगंतुक और वाहन', 'पहले मोबाइल या गाड़ी नंबर। Check in। जाने पर Mark out।']] },
  store: { file: 'BALSONS_v2027_Quick_Card_Store.pdf', title: ['Store', 'स्टोर'], sub: ['At the counter', 'काउंटर पर'], rows: [
    ['Issue', 'Issue & Return. Scan item and card, quantity, date, signature, Issue.', 'जारी करना', 'Issue & Return। सामान और कार्ड स्कैन करें, मात्रा, तारीख, हस्ताक्षर, Issue।'],
    ['Return', 'Loans and returns, Return. Enter how many came back and the condition.', 'वापसी', 'Loans and returns, Return। कितने लौटे और हालत लिखें।'],
    ['From the Gate', 'Stock Inward / GRN. Check, then Accept, Correct or Reject.', 'गेट से सामान', 'Stock Inward / GRN। जाँचें, फिर Accept, Correct या Reject।'],
    ['Locked item', 'The certificate has expired. Do not issue. Certificates, Renew.', 'लॉक सामान', 'प्रमाणपत्र खत्म है। जारी न करें। Certificates में Renew।'],
    ['TBD', 'Not counted yet, not 0. Count it and enter the number.', 'TBD', 'अभी गिना नहीं गया, यह 0 नहीं है। गिनकर संख्या भरें।']] },
  purchase: { file: 'BALSONS_v2027_Quick_Card_Purchase.pdf', title: ['Purchase', 'खरीद'], sub: ['From the need to the payment', 'ज़रूरत से भुगतान तक'], rows: [
    ['Ask vendors', 'Requirements, Ask vendors. Send the papers. Type in rates.', 'रेट पूछना', 'Requirements, Ask vendors। कागज़ भेजें। Type in rates में रेट भरें।'],
    ['Order', 'Compare quotes, Make the order, Send to Admin.', 'ऑर्डर', 'Compare quotes, Make the order, फिर Send to Admin।'],
    ['After the approval', 'Send the paper to the vendor. Then press Mark as sent.', 'स्वीकृति के बाद', 'विक्रेता को कागज़ भेजें। फिर Mark as sent दबाएँ।'],
    ['Late goods', 'Deliveries, Late, Remind. Send the message.', 'देर से आने वाला सामान', 'Deliveries, Late, Remind। संदेश भेजें।'],
    ['Bill', 'Enter a bill as on the paper. Red line: do not pay it in full.', 'बिल', 'Enter a bill में कागज़ जैसा भरें। लाल लाइन: पूरा भुगतान न करें।']] },
  expense: { file: 'BALSONS_v2027_Quick_Card_Expense.pdf', title: ['Expense', 'खर्च'], sub: ['Every day, only for Admin', 'हर दिन, केवल Admin के लिए'], rows: [
    ['Expense', 'New expense. Item, amount, payer, photo. Save.', 'खर्च', 'New expense। चीज़, रकम, किसने दिया, फ़ोटो। Save।'],
    ['Give money', 'Give money. Person, amount, purpose, date. Let the person sign.', 'पैसा देना', 'Give money। व्यक्ति, रकम, काम, तारीख। हस्ताक्षर लें।'],
    ['Settle', 'Enter each bill with this person under Paid from. The rest: Money returned.', 'हिसाब लेना', 'हर बिल लिखें, Paid from में वही व्यक्ति। बाकी: Money returned।'],
    ['Count the cash', 'Count cash. Type notes and coins. Save.', 'नकद गिनना', 'Count cash। नोट और सिक्के लिखें। Save the count।'],
    ['Close the day', 'Approval Centre. Answer the questions, then It is right: close.', 'दिन बंद करना', 'Approval Centre। सवालों के जवाब दें, फिर It is right: close।']],
    last: ['PIN locked or forgotten?', 'Ask the owner of the Google account. Never tell your PIN to anyone.', 'PIN लॉक है या भूल गए?', 'Google खाते के मालिक से कहें। अपना PIN किसी को न बताएँ।'] }
};
const LOOK = `
@page { size: A4; margin: 0; } *, *::before, *::after { box-sizing: border-box; } body { margin: 0; color: #0F2A31; font-family: Inter, "Noto Sans Devanagari", sans-serif; }
.sheet { position: relative; width: 210mm; height: 297mm; display: grid; grid-template: repeat(2, 148.5mm) / repeat(2, 105mm); break-after: page; } .sheet:last-child { break-after: auto; }
.cut { position: absolute; background: #8FA5AB; } .cut.v { left: 105mm; width: .2mm; height: 6mm; } .cut.h { top: 148.5mm; height: .2mm; width: 6mm; }
.card { overflow: hidden; padding: 6mm 6.5mm 5mm; display: flex; flex-direction: column; } header { display: flex; align-items: center; justify-content: space-between; background: var(--c); color: #fff; border-radius: 3mm; padding: 2.6mm 4mm; } header img { height: 8.5mm; width: auto; background: #fff; border-radius: 1.4mm; padding: .9mm 1.4mm; } h1 { margin: 0; font-size: 19pt; line-height: 1.15; } header p { margin: 0; font-size: 10pt; color: #fff; }
ol { flex: 1; list-style: none; margin: 2.4mm 0 0; padding: 0; display: flex; flex-direction: column; justify-content: space-between; } li { display: grid; grid-template-columns: 7.6mm 1fr; column-gap: 2mm; } li > b { width: 7.2mm; height: 7.2mm; border-radius: 50%; background: #D0112B; color: #fff; font-size: 12pt; line-height: 7.2mm; text-align: center; }
h2 { margin: 0; font-size: 13pt; line-height: 1.2; color: var(--c); } li p, .last p { margin: .3mm 0 0; font-size: 10.8pt; line-height: 1.28; }
.last { margin-top: 2.4mm; background: #F1F4F6; border-radius: 2.4mm; padding: 1.8mm 3mm; } .last h2 { font-size: 11.5pt; } .last p + h2 { margin-top: 1mm; } footer { margin-top: 1.4mm; font-size: 7.5pt; color: #4C6168; display: flex; justify-content: space-between; }
[lang=hi] h2 { line-height: 1.35; } [lang=hi] li p, [lang=hi] .last p { line-height: 1.38; font-size: 10.6pt; }`;
export function cardHtml(seat) {
  const c = CARDS[seat], side = i => { const l = i ? 'hi' : 'en', card = '<section class="card" lang="' + l + '"><header><div><h1>' + esc(c.title[i]) + '</h1><p>' + esc(c.sub[i]) + '</p></div><img src="' + logo() + '" alt="BALSONS"></header><ol>' + c.rows.map((r, n) => '<li><b>' + (n + 1) + '</b><div><h2>' + esc(r[i * 2]) + '</h2><p>' + esc(r[i * 2 + 1]) + '</p></div></li>').join('') + '</ol><div class="last">' + (c.last ? [LAST[0], c.last] : LAST).map(r => '<h2>' + esc(r[i * 2]) + '</h2><p>' + esc(r[i * 2 + 1]) + '</p>').join('') + '</div><footer><span>BALSONS v2027, JTRWF Project</span><span>' + pictures().version + '</span></footer></section>'; return '<div class="sheet">' + card.repeat(4) + '<i class="cut v" style="top:0"></i><i class="cut v" style="bottom:0"></i><i class="cut v" style="top:145.5mm"></i><i class="cut h" style="left:0"></i><i class="cut h" style="right:0"></i><i class="cut h" style="left:102mm"></i></div>'; };
  return '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>BALSONS v2027 Quick-Card ' + esc(c.title[0]) + '</title><style>' + fonts() + ':root { --c: ' + { hr: '#6D2F63', gate: '#1A4C93', store: '#00697A', purchase: '#7A3F1D', expense: '#4B5A14' }[seat] + '; }' + LOOK + '</style></head><body>' + side(0) + side(1) + '</body></html>\n';
}
