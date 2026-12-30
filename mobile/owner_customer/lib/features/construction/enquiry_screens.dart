import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

import 'construction_providers.dart';

/// Kalai Construction quotation request: the same questions and choices as the construction
/// website's form (src/lib/mnm/construction-enquiry.ts). The website checks and saves it, then,
/// like the website, WhatsApp opens with the quotation written out (email offered too).
class QuotationFormScreen extends ConsumerStatefulWidget {
  const QuotationFormScreen({super.key});

  @override
  ConsumerState<QuotationFormScreen> createState() => _QuotationFormScreenState();
}

class _QuotationFormScreenState extends ConsumerState<QuotationFormScreen> {
  static const projectTypes = [
    'House or villa', 'Apartments', 'Office or workplace', 'Shop or showroom', 'Factory or warehouse',
    'School, hospital or institution', 'Government or infrastructure', 'Other',
  ];
  static const workNeeded = [
    'New construction', 'Renovation or extension', 'Interior work', 'Design and planning only', 'Complete work from design to handover',
  ];
  static const bedrooms = ['1', '2', '3', '4', '5+'];
  static const land = ['Yes', 'No', 'Buying soon'];
  static const plotUnits = ['sq ft', 'cents', 'acres'];
  static const floors = ['Ground only', 'G+1', 'G+2', 'G+3 or more', 'Not sure'];
  static const plans = ['Approved', 'Plan ready', 'Not started', 'Need help'];
  static const starts = ['Immediately', '1 to 3 months', '3 to 6 months', 'Later'];
  static const budgets = ['Below 25 lakh', '25 to 50 lakh', '50 lakh to 1 crore', '1 to 5 crore', 'Above 5 crore', 'Not decided yet'];
  static const reach = ['Call', 'WhatsApp', 'Email'];
  static const times = ['Morning', 'Afternoon', 'Evening'];

  int _step = 0;
  bool _busy = false;
  final _v = <String, String>{'plotUnit': 'sq ft'};
  bool _siteVisit = false;
  late final _name = TextEditingController(text: ref.read(accountProvider).value?.profile.fullName ?? '');
  late final _mobile = TextEditingController(text: ref.read(accountProvider).value?.profile.phone ?? '');
  late final _email = TextEditingController(text: ref.read(accountProvider).value?.profile.email ?? '');
  final _text = <String, TextEditingController>{
    for (final k in ['peopleCount', 'buildingUse', 'otherBuild', 'siteLocation', 'plotSize', 'builtUpArea', 'description']) k: TextEditingController(),
  };

  @override
  void dispose() {
    for (final c in [_name, _mobile, _email, ..._text.values]) {
      c.dispose();
    }
    super.dispose();
  }

  String? get _problem => switch (_step) {
        0 when _v['projectType'] == null => 'Choose a project type',
        0 when _v['workNeeded'] == null => 'Choose the work needed',
        1 when _text['siteLocation']!.text.trim().length < 2 => 'Enter the site town or area',
        2 when _name.text.trim().length < 2 => 'Enter your name',
        2 when !RegExp(r'^\+?[0-9 ().-]{7,24}$').hasMatch(_mobile.text.trim()) => 'Enter a valid mobile number',
        2 when !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(_email.text.trim()) => 'Enter an email address, such as name@example.com',
        _ => null,
      };

  Map<String, Object?> get _values => {
        ..._v,
        for (final e in _text.entries) e.key: e.value.text.trim(),
        'name': _name.text.trim(),
        'mobile': _mobile.text.trim(),
        'email': _email.text.trim(),
        'freeSiteVisit': _siteVisit,
      };

  Future<bool> _open(Uri uri) => launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);

  /// As on the construction website: the request is saved for the owner, then WhatsApp opens
  /// with the quotation written out so the customer checks it and presses send; email is offered too.
  Future<void> _submit() async {
    setState(() => _busy = true);
    final values = _values;
    final drafts = constructionQuotationDrafts(values);
    Object? failure;
    try {
      await ref.read(enquiryRepositoryProvider).send({'form': 'construction', ...values});
      ref.invalidate(myEnquiriesProvider);
    } catch (e) {
      failure = e;
    }
    if (!mounted) return;
    setState(() => _busy = false);

    var whatsappOpened = false;
    if (failure == null) whatsappOpened = await _open(drafts.whatsapp);
    if (!mounted) return;

    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        icon: Icon(failure == null ? Icons.check_circle_rounded : Icons.error_outline_rounded,
            color: failure == null ? KalaiColors.success : KalaiColors.warning, size: 48),
        title: Text(failure == null ? 'Request received' : 'Not saved yet'),
        content: Text(failure == null
            ? 'Thank you, we have received your quotation request. '
                '${whatsappOpened ? 'WhatsApp has opened with your quotation written out: check it and press send. ' : ''}'
                'You can also send it by email to $constructionQuotationEmail. '
                'Follow the answer under Menu › Help › My enquiries and quotations.'
            : '${AppFailure.from(failure).message}\n\nYou can still send your quotation to our team on WhatsApp or by email now.'),
        actions: [
          TextButton.icon(
            onPressed: () => _open(drafts.mail),
            icon: const Icon(Icons.mail_outline),
            label: const Text('Email'),
          ),
          FilledButton.icon(
            onPressed: () => _open(drafts.whatsapp),
            icon: const Icon(Icons.chat_rounded),
            label: Text(whatsappOpened ? 'WhatsApp again' : 'WhatsApp'),
          ),
          TextButton(onPressed: () => Navigator.pop(context), child: Text(failure == null ? 'Done' : 'Back')),
        ],
      ),
    );
    if (failure == null && mounted) context.pop();
  }

  Widget _choices(String label, String key, List<String> options) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: Theme.of(context).textTheme.titleSmall),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final o in options)
                  ChoiceChip(label: Text(o), selected: _v[key] == o, onSelected: (s) => setState(() => s ? _v[key] = o : _v.remove(key))),
              ],
            ),
          ],
        ),
      );

  Widget _field(String key, String label, {int maxLength = 160, int lines = 1, TextInputType? type}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(
          controller: _text[key],
          maxLength: maxLength,
          maxLines: lines,
          keyboardType: type,
          decoration: InputDecoration(labelText: label, counterText: lines > 1 ? null : ''),
          onChanged: (_) => setState(() {}),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final type = _v['projectType'];
    final steps = <Widget>[
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _choices('What do you want to build?', 'projectType', projectTypes),
          if (type == 'House or villa') _choices('Bedrooms', 'bedrooms', bedrooms),
          if (type == 'Office or workplace') _field('peopleCount', 'About how many people will work there?', maxLength: 40),
          if (type == 'Shop or showroom' || type == 'Factory or warehouse' || type == 'School, hospital or institution')
            _field('buildingUse', 'What will the building be used for?'),
          if (type == 'Other') _field('otherBuild', 'What would you like to build?'),
          _choices('Work needed', 'workNeeded', workNeeded),
        ],
      ),
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _field('siteLocation', 'Site town or area', maxLength: 120),
          _choices('Do you have the land?', 'hasLand', land),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: _field('plotSize', 'Plot size', maxLength: 40, type: TextInputType.number)),
              const SizedBox(width: 10),
              DropdownButton<String>(
                value: _v['plotUnit'],
                items: [for (final u in plotUnits) DropdownMenuItem(value: u, child: Text(u))],
                onChanged: (u) => setState(() => _v['plotUnit'] = u ?? 'sq ft'),
              ),
            ],
          ),
          _field('builtUpArea', 'Built-up area (sq ft)', maxLength: 40, type: TextInputType.number),
          _choices('Floors', 'floors', floors),
          _choices('Plan or approval', 'planStatus', plans),
          _choices('When do you want to start?', 'startTime', starts),
          _choices('Budget', 'budget', budgets),
        ],
      ),
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(controller: _name, maxLength: 80, decoration: const InputDecoration(labelText: 'Your name', counterText: ''), onChanged: (_) => setState(() {})),
          const SizedBox(height: 12),
          TextField(
            controller: _mobile,
            keyboardType: TextInputType.phone,
            maxLength: 24,
            decoration: const InputDecoration(labelText: 'Mobile number', counterText: ''),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            maxLength: 254,
            decoration: const InputDecoration(labelText: 'Email', counterText: ''),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 14),
          _choices('How should we reach you?', 'reachBy', reach),
          _choices('Best time to call', 'bestTime', times),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _siteVisit,
            onChanged: (v) => setState(() => _siteVisit = v),
            title: const Text('I would like a free site visit'),
          ),
          _field('description', 'Anything else we should know? (optional)', maxLength: 1500, lines: 4),
        ],
      ),
    ];
    const titles = ['Your project', 'Site and budget', 'Your details'];
    final problem = _problem;

    return Scaffold(
      appBar: AppBar(title: const Text('Request a quotation')),
      body: Column(
        children: [
          LinearProgressIndicator(value: (_step + 1) / 3, color: const Color(0xFFF59E0B)),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
            child: Row(children: [
              Text('Step ${_step + 1} of 3 · ', style: Theme.of(context).textTheme.labelLarge),
              Text(titles[_step], style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            ]),
          ),
          Expanded(child: SingleChildScrollView(padding: const EdgeInsets.all(16), child: steps[_step])),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (problem != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(problem, style: const TextStyle(color: KalaiColors.danger))),
              Row(
                children: [
                  if (_step > 0) Expanded(child: OutlinedButton(onPressed: () => setState(() => _step--), child: const Text('Back'))),
                  if (_step > 0) const SizedBox(width: 12),
                  Expanded(
                    flex: 2,
                    child: FilledButton(
                      onPressed: problem != null || _busy ? null : (_step < 2 ? () => setState(() => _step++) : _submit),
                      child: _busy
                          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.2))
                          : Text(_step < 2 ? 'Next' : 'Send request'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// An enquiry to any of the three businesses, as the website's contact form sends.
class EnquiryFormScreen extends ConsumerStatefulWidget {
  const EnquiryFormScreen({super.key, this.business});
  final Business? business;

  @override
  ConsumerState<EnquiryFormScreen> createState() => _EnquiryFormScreenState();
}

class _EnquiryFormScreenState extends ConsumerState<EnquiryFormScreen> {
  final _form = GlobalKey<FormState>();
  late Business? _business = widget.business;
  final _subject = TextEditingController();
  final _message = TextEditingController();
  bool _quotation = false;
  bool _busy = false;

  @override
  void dispose() {
    _subject.dispose();
    _message.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await ref.read(enquiryRepositoryProvider).send({
        'form': 'general',
        'business': _business?.slug ?? 'general',
        'subject': _subject.text.trim(),
        'message': _message.text.trim(),
        if (_quotation) 'kind': 'quotation',
      });
      ref.invalidate(myEnquiriesProvider);
      if (!mounted) return;
      showMessage(context, 'Message sent. We will reply soon.');
      context.pop();
    } catch (e) {
      if (mounted) showMessage(context, AppFailure.from(e).message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Send an enquiry')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            DropdownButtonFormField<Business?>(
              initialValue: _business,
              decoration: const InputDecoration(labelText: 'About'),
              items: [
                for (final b in Business.values) DropdownMenuItem(value: b, child: Text(b.name)),
                const DropdownMenuItem(value: null, child: Text('General enquiry')),
              ],
              onChanged: (b) => setState(() => _business = b),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _subject,
              maxLength: 120,
              decoration: const InputDecoration(labelText: 'Subject'),
              validator: (v) => (v ?? '').trim().length < 3 ? 'Enter a subject' : null,
            ),
            const SizedBox(height: 8),
            TextFormField(
              controller: _message,
              maxLength: 3000,
              maxLines: 6,
              decoration: const InputDecoration(labelText: 'Message', alignLabelWithHint: true),
              validator: (v) => (v ?? '').trim().length < 10 ? 'Write at least 10 characters' : null,
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _quotation,
              onChanged: (v) => setState(() => _quotation = v),
              title: const Text('I would like a price quotation'),
            ),
            const SizedBox(height: 8),
            FilledButton(onPressed: _busy ? null : _send, child: Text(_busy ? 'Sending…' : 'Send')),
            const SizedBox(height: 8),
            Text('We reply using the name, email and phone on your account.', style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
    );
  }
}

/// The customer's enquiries and quotations across all three businesses.
class MyEnquiriesScreen extends ConsumerWidget {
  const MyEnquiriesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(myEnquiriesProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('My enquiries')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/customer/enquiry/new'),
        icon: const Icon(Icons.edit_outlined),
        label: const Text('New enquiry'),
      ),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(myEnquiriesProvider.future),
        child: AsyncView(
          value: list,
          onRetry: () => ref.invalidate(myEnquiriesProvider),
          data: (items) => items.isEmpty
              ? ListView(children: const [EmptyState(icon: Icons.forum_outlined, title: 'No enquiries yet')])
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
                  itemCount: items.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (_, i) => EnquiryCard(enquiry: items[i], path: '/customer/enquiry/${items[i].id}'),
                ),
        ),
      ),
    );
  }
}

class EnquiryCard extends StatelessWidget {
  const EnquiryCard({super.key, required this.enquiry, required this.path, this.showName = false});
  final Enquiry enquiry;
  final String path;
  final bool showName;

  @override
  Widget build(BuildContext context) {
    final e = enquiry;
    final color = e.business?.color ?? KalaiColors.violet;
    return Card(
      margin: EdgeInsets.zero,
      child: ListTile(
        onTap: () => context.push(path),
        leading: CircleAvatar(backgroundColor: color.withValues(alpha: 0.14), child: Icon(e.business?.icon ?? Icons.forum_outlined, color: color)),
        title: Text(e.subject, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text([if (showName) e.name, e.businessName, Fmt.dateTime(e.createdAt)].join(' · ')),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Pill(label: e.statusLabel, color: e.status == 'new' ? KalaiColors.warning : (e.status == 'closed' ? Colors.grey : KalaiColors.violet)),
            if (e.quoteStatus != null) ...[
              const SizedBox(height: 4),
              Text('Quote ${e.quoteStatus}', style: Theme.of(context).textTheme.labelSmall),
            ],
          ],
        ),
      ),
    );
  }
}

/// One enquiry: what was asked, the reply, and a quotation to accept or decline.
class MyEnquiryScreen extends ConsumerWidget {
  const MyEnquiryScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final enquiry = ref.watch(enquiryProvider(id));
    return Scaffold(
      appBar: AppBar(title: const Text('Enquiry')),
      body: AsyncView(
        value: enquiry,
        onRetry: () => ref.invalidate(enquiryProvider(id)),
        data: (e) {
          if (e == null) return const EmptyState(icon: Icons.search_off_rounded, title: 'Not found');
          final theme = Theme.of(context);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              EnquiryDetails(enquiry: e),
              if (e.response != null)
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.reply_rounded),
                    title: const Text('Our reply'),
                    subtitle: Text(e.response!, style: theme.textTheme.bodyMedium),
                  ),
                ),
              if (e.quoteAmount != null) ...[
                QuoteCard(enquiry: e),
                if (e.canAnswerQuote)
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => _answer(context, ref, e, false),
                          child: const Text('Decline'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: FilledButton(
                          onPressed: () => _answer(context, ref, e, true),
                          child: const Text('Accept quotation'),
                        ),
                      ),
                    ],
                  ),
              ],
            ],
          );
        },
      ),
    );
  }

  Future<void> _answer(BuildContext context, WidgetRef ref, Enquiry e, bool accept) async {
    final ok = await confirmAction(
      context,
      title: accept ? 'Accept this quotation?' : 'Decline this quotation?',
      message: accept ? 'We will contact you to take it forward.' : null,
      action: accept ? 'Accept' : 'Decline',
      danger: !accept,
    );
    if (!ok || !context.mounted) return;
    await runAction(context, () => ref.read(enquiryRepositoryProvider).answerQuotation(e.id, accept: accept),
        success: accept ? 'Quotation accepted. Thank you!' : 'Quotation declined.');
    ref.invalidate(enquiryProvider(e.id));
    ref.invalidate(myEnquiriesProvider);
  }
}

class EnquiryDetails extends StatelessWidget {
  const EnquiryDetails({super.key, required this.enquiry});
  final Enquiry enquiry;

  @override
  Widget build(BuildContext context) {
    final e = enquiry;
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              Pill(label: e.businessName, color: e.business?.color ?? KalaiColors.violet),
              const SizedBox(width: 8),
              Pill(label: e.statusLabel, color: Colors.blueGrey),
              if (e.isQuotation) ...[const SizedBox(width: 8), const Pill(label: 'Quotation request', color: Color(0xFFF59E0B))],
            ]),
            const SizedBox(height: 12),
            Text(e.subject, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            Text(Fmt.dateTime(e.createdAt), style: theme.textTheme.bodySmall),
            const SizedBox(height: 10),
            SelectableText(e.message, style: theme.textTheme.bodyMedium?.copyWith(height: 1.5)),
          ],
        ),
      ),
    );
  }
}

class QuoteCard extends StatelessWidget {
  const QuoteCard({super.key, required this.enquiry});
  final Enquiry enquiry;

  @override
  Widget build(BuildContext context) {
    final e = enquiry;
    final theme = Theme.of(context);
    return Card(
      color: const Color(0xFFF59E0B).withValues(alpha: 0.1),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Quotation', style: theme.textTheme.labelLarge),
            Text(Fmt.money(e.quoteAmount), style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
            if (e.quoteValidUntil != null)
              Text(e.quoteExpired ? 'Expired on ${Fmt.date(e.quoteValidUntil)}' : 'Valid until ${Fmt.date(e.quoteValidUntil)}',
                  style: TextStyle(color: e.quoteExpired ? KalaiColors.danger : null)),
            if (e.quoteStatus != null) Text('Status: ${Fmt.titleCase(e.quoteStatus!)}'),
            if (e.quoteDetails != null) ...[const SizedBox(height: 8), Text(e.quoteDetails!, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45))],
          ],
        ),
      ),
    );
  }
}
