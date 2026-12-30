import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

import '../common/launch.dart';
import '../common/notifications_screen.dart';
import '../common/side_menu.dart';
import '../construction/enquiry_screens.dart' show EnquiryCard, EnquiryDetails, QuoteCard;

final ownerEnquiriesProvider = FutureProvider.autoDispose.family<List<Enquiry>, (Business?, String?)>((ref, args) {
  refreshEvery(ref, const Duration(seconds: 60));
  return ref.watch(enquiryRepositoryProvider).all(business: args.$1, status: args.$2);
});

final ownerEnquiryProvider = FutureProvider.autoDispose.family<Enquiry?, String>((ref, id) => ref.watch(enquiryRepositoryProvider).byId(id));
final enquiryNoteProvider = FutureProvider.autoDispose.family<String?, String>((ref, id) => ref.watch(enquiryRepositoryProvider).note(id));

/// Enquiries and quotation requests for all three businesses, including every Kalai Construction
/// quotation request, as in the admin site's Enquiries page.
class EnquiriesTab extends ConsumerStatefulWidget {
  const EnquiriesTab({super.key});

  @override
  ConsumerState<EnquiriesTab> createState() => _EnquiriesTabState();
}

class _EnquiriesTabState extends ConsumerState<EnquiriesTab> {
  Business? _business;
  String? _status = 'new';

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(ownerEnquiriesProvider((_business, _status)));
    return Scaffold(
      appBar: AppBar(leading: menuButton(context), title: const Text('Enquiries and quotations'), actions: const [NotificationBell()]),
      body: Column(
        children: [
          SizedBox(
            height: 48,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(label: const Text('All businesses'), selected: _business == null, onSelected: (_) => setState(() => _business = null)),
                ),
                for (final b in Business.values)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      avatar: Icon(b.icon, size: 16, color: b.color),
                      label: Text(b.name.replaceFirst('Kalai ', '')),
                      selected: _business == b,
                      onSelected: (_) => setState(() => _business = b),
                    ),
                  ),
              ],
            ),
          ),
          SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: [
                for (final (value, label) in [('new', 'New'), ('in_progress', 'In progress'), ('responded', 'Answered'), ('closed', 'Closed'), (null, 'All')])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: FilterChip(label: Text(label), selected: _status == value, onSelected: (_) => setState(() => _status = value)),
                  ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.refresh(ownerEnquiriesProvider((_business, _status)).future),
              child: AsyncView(
                value: list,
                onRetry: () => ref.invalidate(ownerEnquiriesProvider((_business, _status))),
                data: (items) => items.isEmpty
                    ? ListView(children: const [EmptyState(icon: Icons.mark_email_read_outlined, title: 'Nothing here')])
                    : ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: items.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (_, i) => EnquiryCard(enquiry: items[i], path: '/owner/enquiry/${items[i].id}', showName: true),
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One enquiry for the owner: contact the person, reply and set the status, send a quotation,
/// keep a private note. The same database writes as the admin site.
class OwnerEnquiryScreen extends ConsumerWidget {
  const OwnerEnquiryScreen({super.key, required this.id});
  final String id;

  void _refresh(WidgetRef ref) {
    ref.invalidate(ownerEnquiryProvider(id));
    ref.invalidate(ownerEnquiriesProvider);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final enquiry = ref.watch(ownerEnquiryProvider(id));
    return Scaffold(
      appBar: AppBar(title: const Text('Enquiry')),
      body: AsyncView(
        value: enquiry,
        onRetry: () => ref.invalidate(ownerEnquiryProvider(id)),
        data: (e) {
          if (e == null) return const EmptyState(icon: Icons.search_off_rounded, title: 'Not found');
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
            children: [
              EnquiryDetails(enquiry: e),
              Card(
                child: Column(
                  children: [
                    ListTile(leading: const Icon(Icons.person_outline), title: Text(e.name)),
                    ListTile(leading: const Icon(Icons.call_outlined), title: Text(e.phone), onTap: () => callNumber(context, e.phone)),
                    ListTile(
                      leading: const Icon(Icons.mail_outline),
                      title: Text(e.email),
                      onTap: () => launchUrl(Uri(scheme: 'mailto', path: e.email, queryParameters: {'subject': 'Re: ${e.subject}'}))
                          .catchError((_) => false),
                    ),
                  ],
                ),
              ),
              const SectionTitle('Reply and status'),
              _ReplyCard(enquiry: e, onSaved: () => _refresh(ref)),
              const SectionTitle('Quotation'),
              if (e.quoteAmount != null) QuoteCard(enquiry: e),
              if (e.quoteStatus != 'accepted')
                OutlinedButton.icon(
                  onPressed: () => _quote(context, ref, e),
                  icon: const Icon(Icons.request_quote_outlined),
                  label: Text(e.quoteAmount == null ? 'Send a quotation' : 'Send a new quotation'),
                ),
              const SectionTitle('Private note'),
              _NoteCard(enquiryId: e.id),
            ],
          );
        },
      ),
    );
  }

  Future<void> _quote(BuildContext context, WidgetRef ref, Enquiry e) async {
    final amount = TextEditingController(text: e.quoteAmount?.toStringAsFixed(0) ?? '');
    final details = TextEditingController(text: e.quoteDetails ?? '');
    var until = DateTime.now().add(const Duration(days: 15));
    final sent = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => StatefulBuilder(
        builder: (context, setState) => Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, MediaQuery.viewInsetsOf(context).bottom + 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Quotation for ${e.name}', style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 12),
              TextField(controller: amount, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Amount (₹)')),
              const SizedBox(height: 10),
              TextField(controller: details, maxLength: 2000, maxLines: 4, decoration: const InputDecoration(labelText: 'What it includes', alignLabelWithHint: true)),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.event_outlined),
                title: Text('Valid until ${Fmt.date(until)}'),
                onTap: () async {
                  final now = DateTime.now();
                  final picked = await showDatePicker(context: context, firstDate: now, lastDate: now.add(const Duration(days: 365)), initialDate: until);
                  if (picked != null) setState(() => until = picked);
                },
              ),
              FilledButton(
                onPressed: () async {
                  final value = double.tryParse(amount.text.trim().replaceAll(',', ''));
                  if (value == null || value <= 0) return showMessage(context, 'Enter the amount', error: true);
                  if (details.text.trim().length < 5) return showMessage(context, 'Describe what the quotation includes', error: true);
                  final ok = await runAction(
                    context,
                    () => ref.read(enquiryRepositoryProvider).sendQuotation(e.id, amount: value, validUntil: until, details: details.text),
                    success: 'Quotation sent. The customer is notified.',
                  );
                  if (ok && context.mounted) Navigator.pop(context, true);
                },
                child: const Text('Send quotation'),
              ),
            ],
          ),
        ),
      ),
    );
    if (sent == true) _refresh(ref);
  }
}

class _ReplyCard extends ConsumerStatefulWidget {
  const _ReplyCard({required this.enquiry, required this.onSaved});
  final Enquiry enquiry;
  final VoidCallback onSaved;

  @override
  ConsumerState<_ReplyCard> createState() => _ReplyCardState();
}

class _ReplyCardState extends ConsumerState<_ReplyCard> {
  late final _response = TextEditingController(text: widget.enquiry.response ?? '');
  late String _status = widget.enquiry.status;
  bool _busy = false;

  @override
  void dispose() {
    _response.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'new', label: Text('New')),
                ButtonSegment(value: 'in_progress', label: Text('Working')),
                ButtonSegment(value: 'responded', label: Text('Answered')),
                ButtonSegment(value: 'closed', label: Text('Closed')),
              ],
              selected: {_status},
              showSelectedIcon: false,
              onSelectionChanged: (s) => setState(() => _status = s.first),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _response,
              maxLength: 4000,
              maxLines: 4,
              decoration: const InputDecoration(labelText: 'Reply the customer sees', alignLabelWithHint: true),
            ),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () async {
                      setState(() => _busy = true);
                      await runAction(
                        context,
                        () => ref.read(enquiryRepositoryProvider).respond(widget.enquiry.id, status: _status, response: _response.text),
                        success: 'Saved',
                      );
                      if (mounted) setState(() => _busy = false);
                      widget.onSaved();
                    },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
  }
}

class _NoteCard extends ConsumerStatefulWidget {
  const _NoteCard({required this.enquiryId});
  final String enquiryId;

  @override
  ConsumerState<_NoteCard> createState() => _NoteCardState();
}

class _NoteCardState extends ConsumerState<_NoteCard> {
  final _note = TextEditingController();
  bool _loaded = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final note = ref.watch(enquiryNoteProvider(widget.enquiryId));
    if (!_loaded && note.hasValue) {
      _note.text = note.value ?? '';
      _loaded = true;
    }
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: _note,
              maxLength: 2000,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Only you can see this', alignLabelWithHint: true),
            ),
            OutlinedButton(
              onPressed: () async {
                await runAction(context, () => ref.read(enquiryRepositoryProvider).saveNote(widget.enquiryId, _note.text), success: 'Note saved');
                ref.invalidate(enquiryNoteProvider(widget.enquiryId));
              },
              child: const Text('Save note'),
            ),
          ],
        ),
      ),
    );
  }
}
