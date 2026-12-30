import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../construction/construction_providers.dart';
import 'customer_providers.dart';
import 'workspace_widgets.dart';

/// The filters of "My bookings", as on the website.
enum BookingFilter {
  all('All'),
  upcoming('Upcoming'),
  active('Active'),
  completed('Completed'),
  cancelled('Cancelled');

  const BookingFilter(this.label);
  final String label;

  bool matches(Booking b) => switch (this) {
        all => true,
        upcoming => b.status.isUpcoming,
        active => b.status.isActive,
        completed => b.status == BookingStatus.tripCompleted,
        cancelled => b.status == BookingStatus.cancelled || b.status == BookingStatus.rejected,
      };

  static BookingFilter parse(String? value) => BookingFilter.values.firstWhere((f) => f.name == value, orElse: () => BookingFilter.all);
}

/// "My bookings", like the website: every trip with filter tabs and counts, a search by
/// reference or place, and below them the customer's Eco Plates and Construction requests.
class MyBookingsScreen extends ConsumerStatefulWidget {
  const MyBookingsScreen({super.key, this.initialFilter = BookingFilter.all, this.standalone = false});
  final BookingFilter initialFilter;

  /// True when opened as its own page (with a back arrow) instead of as a section.
  final bool standalone;

  @override
  ConsumerState<MyBookingsScreen> createState() => _MyBookingsScreenState();
}

class _MyBookingsScreenState extends ConsumerState<MyBookingsScreen> {
  late BookingFilter _filter = widget.initialFilter;
  final _search = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  bool _found(Booking b) {
    if (_query.isEmpty) return true;
    final q = _query.toLowerCase();
    return b.reference.toLowerCase().contains(q) ||
        b.pickup.toLowerCase().contains(q) ||
        b.drop.toLowerCase().contains(q) ||
        b.stops.any((s) => s.toLowerCase().contains(q));
  }

  @override
  Widget build(BuildContext context) {
    final bookings = ref.watch(myBookingsProvider);
    final enquiries = ref.watch(myEnquiriesProvider).value ?? const <Enquiry>[];
    final all = bookings.value ?? const <Booking>[];

    final body = RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(myEnquiriesProvider);
        ref.invalidate(myBookingsProvider);
        await ref.read(myBookingsProvider.future);
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          if (!widget.standalone)
            PageTop(
              title: 'My bookings',
              subtitle: 'All your trips in one place. Open a booking to see its details, payments and progress.',
              action: FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
                onPressed: () => context.push('/customer/book'),
                child: const Text('Book a vehicle'),
              ),
            )
          else
            const SizedBox(height: 8),
          SizedBox(
            height: 50,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
              itemCount: BookingFilter.values.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (_, i) {
                final f = BookingFilter.values[i];
                return ChoiceChip(
                  label: Text('${f.label}  ${all.where(f.matches).length}'),
                  selected: _filter == f,
                  onSelected: (_) => setState(() => _filter = f),
                );
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
            child: TextField(
              controller: _search,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Search by reference or place',
                prefixIcon: const Icon(Icons.search),
                suffixIcon: _query.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Clear',
                        icon: const Icon(Icons.close),
                        onPressed: () => setState(() {
                          _search.clear();
                          _query = '';
                        }),
                      ),
              ),
              onChanged: (v) => setState(() => _query = v.trim()),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Card(
              margin: EdgeInsets.zero,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                child: bookings.when(
                  loading: () => const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
                  error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(myBookingsProvider)),
                  data: (list) {
                    final shown = list.where(_filter.matches).where(_found).toList();
                    if (shown.isEmpty) {
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 24),
                        child: Text(
                          list.isEmpty ? "You haven't booked a trip yet. When you do, it will appear here." : 'No bookings match.',
                          textAlign: TextAlign.center,
                        ),
                      );
                    }
                    return Column(children: [for (final (i, b) in shown.indexed) BookingRow(booking: b, divider: i > 0)]);
                  },
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
            child: PanelCard(
              title: 'Eco Plates and Construction requests',
              onViewAll: enquiries.isEmpty ? null : () => context.push('/customer/enquiries'),
              child: enquiries.isEmpty
                  ? const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text("You haven't sent any enquiries yet."))
                  : Column(children: [for (final (i, e) in enquiries.take(5).indexed) EnquiryRow(enquiry: e, divider: i > 0, showDetails: true)]),
            ),
          ),
        ],
      ),
    );

    if (!widget.standalone) return body;
    return Scaffold(appBar: AppBar(title: Text(_filter == BookingFilter.completed ? 'Travel history' : 'My bookings')), body: body);
  }
}
