import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_core/kalai_core.dart';

void main() {
  final values = <String, Object?>{
    'projectType': 'house',
    'workNeeded': 'newBuild',
    'bedrooms': '3',
    'floors': '2',
    'siteLocation': 'Tiruppur',
    'plotSize': '2400',
    'plotUnit': 'sqft',
    'budget': '',
    'name': 'Test Customer',
    'mobile': '9876543210',
    'email': 'test@example.com',
    'freeSiteVisit': true,
  };

  test('the WhatsApp draft goes to the construction number with the quotation written out', () {
    final drafts = constructionQuotationDrafts(values);
    expect(drafts.whatsapp.host, 'wa.me');
    expect(drafts.whatsapp.path, '/$constructionWhatsAppNumber');
    final text = drafts.whatsapp.queryParameters['text']!;
    expect(text, startsWith('Hello Kalai Construction, I would like a quotation.\n\nName: Test Customer\nMobile: 9876543210\nEmail: test@example.com'));
    expect(text, contains('Tiruppur'));
    expect(text, contains(formatConstructionMessage(values)));
  });

  test('the email draft goes to the support inbox with the website subject', () {
    final mail = constructionQuotationDrafts(values).mail;
    expect(mail.scheme, 'mailto');
    expect(mail.path, constructionQuotationEmail);
    expect(mail.toString(), contains(Uri.encodeComponent('Quotation request: ${buildConstructionSubject(values)}')));
  });
}
