/// Kalai Construction's WhatsApp number and quotation inbox, from the construction website
/// (src/lib/mnm/content.ts `company.whatsappNumber` and `company.quotationEmail`).
const constructionWhatsAppNumber = '917708811449';
const constructionQuotationEmail = 'support@kalaibusiness.com';

const _messageLimit = 3000; // src/lib/enquiry.ts fieldLimits.message
const _subjectLimit = 120; // fieldLimits.subject

String _v(Map<String, Object?> values, String key) => (values[key] ?? '').toString().trim();

/// `buildConstructionSubject` from src/lib/mnm/construction-enquiry.ts.
String buildConstructionSubject(Map<String, Object?> values) {
  final base = 'Construction: ${_v(values, 'projectType')} - ${_v(values, 'siteLocation')}';
  return base.length > _subjectLimit ? base.substring(0, _subjectLimit) : base;
}

/// `formatConstructionMessage` from src/lib/mnm/construction-enquiry.ts, line for line.
String formatConstructionMessage(Map<String, Object?> values) {
  String v(String key) => _v(values, key);
  final lines = <String>[
    'Project Type: ${v('projectType')}',
    'Work Needed: ${v('workNeeded')}',
    'Site Location: ${v('siteLocation')}',
  ];
  if (v('budget').isNotEmpty) lines.add('Budget: ${v('budget')}');
  if (v('startTime').isNotEmpty) lines.add('Start Time: ${v('startTime')}');

  if (v('bedrooms').isNotEmpty) lines.add('Bedrooms: ${v('bedrooms')}');
  if (v('peopleCount').isNotEmpty) lines.add('Approximate People: ${v('peopleCount')}');
  if (v('buildingUse').isNotEmpty) lines.add('Building Use: ${v('buildingUse')}');
  if (v('otherBuild').isNotEmpty) lines.add('What to Build: ${v('otherBuild')}');

  if (v('hasLand').isNotEmpty) lines.add('Land Available: ${v('hasLand')}');
  if (v('plotSize').isNotEmpty) lines.add('Plot Size: ${v('plotSize')} ${v('plotUnit')}');
  if (v('builtUpArea').isNotEmpty) lines.add('Built-up Area: ${v('builtUpArea')} sq ft');
  if (v('floors').isNotEmpty) lines.add('Floors: ${v('floors')}');
  if (v('planStatus').isNotEmpty) lines.add('Plan / Approval: ${v('planStatus')}');

  if (v('reachBy').isNotEmpty) lines.add('Preferred Contact: ${v('reachBy')}');
  if (v('bestTime').isNotEmpty) lines.add('Best Time to Call: ${v('bestTime')}');
  if (values['freeSiteVisit'] == true) lines.add('Free Site Visit: Yes');

  final header = lines.join('\n');
  String clip(String s, int n) => s.length > n ? s.substring(0, n) : s;
  final description = v('description');
  if (description.isEmpty) return clip(header, _messageLimit);

  final prefix = '$header\n\nDescription:\n';
  final remaining = _messageLimit - prefix.length;
  if (remaining <= 0) return clip(header, _messageLimit);
  if (description.length <= remaining) return '$prefix$description';
  if (remaining <= 3) return '$prefix${description.substring(0, remaining)}';
  return '$prefix${description.substring(0, remaining - 3)}...';
}

/// The WhatsApp and email drafts the construction website opens after a quotation request
/// (src/components/mnm/EnquiryForm.tsx): the customer checks the text and presses send.
({Uri whatsapp, Uri mail}) constructionQuotationDrafts(Map<String, Object?> values) {
  final text = [
    'Hello Kalai Construction, I would like a quotation.',
    '',
    'Name: ${_v(values, 'name')}',
    'Mobile: ${_v(values, 'mobile')}',
    'Email: ${_v(values, 'email')}',
    '',
    formatConstructionMessage(values),
  ].join('\n');
  final subject = 'Quotation request: ${buildConstructionSubject(values)}';
  return (
    whatsapp: Uri.parse('https://wa.me/$constructionWhatsAppNumber?text=${Uri.encodeComponent(text)}'),
    mail: Uri.parse('mailto:$constructionQuotationEmail?subject=${Uri.encodeComponent(subject)}&body=${Uri.encodeComponent(text)}'),
  );
}
