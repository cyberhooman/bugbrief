export const samples = [
  {
    id: 'receipt',
    label: 'Duplicate receipts',
    category: 'Checkout',
    notes: `Hey! I added a canvas tote to my cart, went to checkout, then tapped Pay once.

I got two receipts for the same order. I expected just one confirmation email.

Safari 18.2 on iPhone 15. My email is maya.lee@example.com.`,
  },
  {
    id: 'export',
    label: 'Blank PDF',
    category: 'Reports',
    notes: `The exported PDF is blank.

I opened my monthly report and clicked Export as PDF. It should show all the charts from the report.
Happens every time. Chrome 131 on Windows 11.

My account is riley@example.org, phone +1 202-555-0144.`,
  },
  {
    id: 'draft',
    label: 'Draft disappears',
    category: 'Editor',
    notes: `I created a note, typed a title, then switched to another tab.
When I came back, the draft was gone.

This happened twice today. Firefox 133 on macOS 15.
Ticket #48372. Contact me at kai@example.net.`,
  },
] as const
export type SampleID = (typeof samples)[number]['id']
