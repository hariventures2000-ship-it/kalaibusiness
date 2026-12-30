import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

/// Ways to reach Kalai Travels, from the owner's settings (`company_settings`), as on the website.
/// Lines the owner has not filled in are left out.
class SupportCard extends ConsumerWidget {
  const SupportCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final company = ref.watch(companyInfoProvider).value ?? CompanyInfo.empty;
    final theme = Theme.of(context);

    Future<void> open(String? uri) async {
      if (uri == null) return;
      final ok = await launchUrl(Uri.parse(uri), mode: LaunchMode.externalApplication).catchError((_) => false);
      if (!ok && context.mounted) showMessage(context, 'Could not open that', error: true);
    }

    if (!company.hasAny) {
      return Card(
        child: ListTile(
          leading: const Icon(Icons.support_agent_rounded),
          title: const Text('Support'),
          subtitle: Text('Contact details will be added soon.', style: theme.textTheme.bodySmall),
        ),
      );
    }
    return Card(
      child: Column(
        children: [
          if (company.phone != null)
            ListTile(leading: const Icon(Icons.call_outlined), title: const Text('Call us'), subtitle: Text(company.phone!), onTap: () => open(company.telUri)),
          if (company.whatsapp != null)
            ListTile(leading: const Icon(Icons.chat_outlined), title: const Text('WhatsApp'), subtitle: Text(company.whatsapp!), onTap: () => open(company.whatsappUri)),
          if (company.email != null)
            ListTile(leading: const Icon(Icons.mail_outline), title: const Text('Email'), subtitle: Text(company.email!), onTap: () => open(company.mailUri)),
          if (company.hours != null)
            ListTile(leading: const Icon(Icons.schedule_outlined), title: const Text('Business hours'), subtitle: Text(company.hours!)),
        ],
      ),
    );
  }
}
