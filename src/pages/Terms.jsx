import { Link } from 'react-router-dom'
import { useSettings } from '../context/SettingsContext'
import { useSeo } from '../lib/useSeo'

// Terms & Conditions page (/terms), linked from the footer, checkout and sign-up.
// The shop name and contact details come from Admin -> Shop Settings. The wording is plain English on purpose.
// To change a rule, edit the text below and change LAST_UPDATED. Have a lawyer read it before you rely on it.
const LAST_UPDATED = '21 December 2026'

const P = ({ children }) => <p className="text-slate-600 leading-relaxed mb-3">{children}</p>
const UL = ({ items }) => (
  <ul className="list-disc pl-5 space-y-1.5 text-slate-600 leading-relaxed mb-3">
    {items.map((item, i) => <li key={i}>{item}</li>)}
  </ul>
)

export default function Terms() {
  const { shopName, settings } = useSettings()
  const shop = shopName || 'the shop'
  useSeo({
    title: 'Terms & Conditions',
    description: `The terms for using the ${shop} website: accounts, orders, Cash on Delivery, delivery, cancellation, refunds and privacy.`,
    path: '/terms',
  })

  const sections = [
    {
      title: 'About these terms',
      body: (
        <>
          <P>These terms apply when you use the {shop} website and place orders with us. By using the website, creating an account or placing an order, you agree to them. If you do not agree, please do not use the website.</P>
          <P>In these terms, "we", "us" and "{shop}" mean the shop that runs this website. "You" means the person using it. We sell groceries, daily needs and similar products for delivery.</P>
        </>
      ),
    },
    {
      title: 'Your account',
      body: (
        <UL items={[
          'You need a working email address. We send a link to it, and you must click that link to activate your account.',
          'Please give correct details and keep your password to yourself. You are responsible for what happens on your account. Tell us at once if someone else uses it.',
          'You must be at least 18 years old, or use the website with the help of a parent or guardian.',
          'We may suspend or close an account that is used for fake orders, abuse or breaking these terms.',
        ]} />
      ),
    },
    {
      title: 'Products, prices and availability',
      body: (
        <UL items={[
          'Photos and descriptions are there to help you choose. The size, shape, colour and weight of fresh items can differ a little from the photo, because they are natural products.',
          'All prices are in Indian Rupees (₹). The price shown when you place your order is the price you pay. Where a crossed-out original price and a "% off" are shown, they show the saving compared with that original price.',
          'We work hard to keep prices and stock correct. If a product was shown at a wrong price, or is out of stock, we may cancel that part of the order or the whole order, and we will tell you before delivery.',
          'Stock is limited. Availability is checked again when you place your order.',
        ]} />
      ),
    },
    {
      title: 'Placing an order',
      body: (
        <UL items={[
          'Putting an item in your cart does not reserve it. Your order is placed when you tap Place Order and see the confirmation page with your Order ID.',
          'Placing an order is a request to buy. It is accepted when its status changes to Confirmed. We may decline an order, for example if an item is unavailable, we cannot reach you, we cannot deliver to your address, or we think the order is fake.',
          'Please check your name, phone number and address before you order. Wrong details can delay or cancel your delivery.',
          'Keep your Order ID. You can follow your order on the Track Order page or in My Orders.',
        ]} />
      ),
    },
    {
      title: 'Payment: Cash on Delivery',
      body: (
        <UL items={[
          'Cash on Delivery is the only payment method for now. You pay in cash to the delivery person when your order arrives. The amount is the total shown on your order. Please keep the right change ready if you can.',
          'If you refuse to accept or pay for a correct order, or nobody is available to receive it, we may cancel the order and may refuse future Cash on Delivery orders from you.',
        ]} />
      ),
    },
    {
      title: 'Delivery',
      body: (
        <UL items={[
          'Delivery is free, as shown in your cart and at checkout.',
          'We deliver to the address you give us. Delivery times we tell you are estimates, not promises. Traffic, weather, festivals and other things outside our control can cause delays.',
          'Please keep your phone on. The delivery person may call you for directions.',
          'If we cannot reach you or deliver after reasonable tries, we may cancel the order.',
          'Please check your items when they arrive.',
        ]} />
      ),
    },
    {
      title: 'Cancelling an order',
      body: (
        <UL items={[
          'You can cancel an order yourself in My Orders while its status is Pending, which is before we confirm it.',
          'After we confirm an order, please call us. We will try to help, but we may not be able to cancel once the order is being prepared or is on its way.',
          'We may also cancel an order for the reasons in these terms. A cancelled order costs you nothing, and its stock goes back to the shop.',
        ]} />
      ),
    },
    {
      title: 'Problems with your order: replacements and refunds',
      body: (
        <>
          <UL items={[
            'If an item is damaged, wrong, missing or not fresh, tell the delivery person straight away, or contact us on the same day (and within 24 hours of delivery) with your Order ID and, if you can, a photo.',
            'We will then, at our choice, replace that item or refund its price.',
            'Fresh and perishable items, such as vegetables, milk and bakery products, spoil quickly. They cannot be returned later for a change of mind. They can be replaced or refunded only for the problems above, reported in time.',
            'We make refunds in cash or by UPI or bank transfer, as we agree with you.',
          ]} />
          <P>This does not take away any right you have under the law.</P>
        </>
      ),
    },
    {
      title: 'Your information and privacy',
      body: (
        <>
          <UL items={[
            'What we collect: your name, email address, phone number, delivery address and notes, your orders, and the password you set (which we cannot read).',
            'Why we use it: to run your account, accept and deliver your orders, contact you about an order, answer your questions and improve the shop.',
            'Who sees it: our team and the delivery person given your order (they see your name, phone and address). The services that run this website for us, such as hosting, the database, email and order notifications, handle it only to do their job. We do not sell your information.',
            'Your device: the website stores small pieces of information on your device, such as your language, your cart and your login, so that it works properly. It does not show you advertising.',
            'Keeping it safe: we use reasonable steps to protect your information. No website can promise perfect security.',
            'Your choices: you can see and change your details in Account. To ask us to correct or delete your account, contact us. We may keep records of orders that the law or our accounts require.',
          ]} />
        </>
      ),
    },
    {
      title: 'Using the website properly',
      body: (
        <UL items={[
          'Do not place fake or prank orders, or give false details.',
          'Do not try to break, overload or get into the website or other people\'s accounts.',
          'Do not use the website for anything illegal.',
        ]} />
      ),
    },
    {
      title: 'Our content',
      body: <P>The text, photos, logo and design of this website belong to {shop}, or are used with permission. Please do not copy them for business use without asking us first.</P>,
    },
    {
      title: 'Our responsibility',
      body: (
        <UL items={[
          'We try to keep the website working, but it may sometimes be unavailable, for example for repairs.',
          'As far as the law allows, we are not responsible for losses caused by things outside our control, such as delays from weather, strikes, or internet and power failures, or for indirect losses. Our responsibility for an order is limited to the price of the products in that order.',
          'Nothing in these terms takes away your rights under Indian consumer law.',
        ]} />
      ),
    },
    {
      title: 'Changes to these terms',
      body: <P>We may update these terms from time to time. The "Last updated" date at the top shows when. If you keep using the website after a change, you accept the new terms. An order you have already placed follows the terms that applied when you placed it.</P>,
    },
    {
      title: 'Governing law',
      body: <P>These terms follow the laws of India. Any dispute will be handled by the courts of the place where the shop is located, without affecting any right you have under the law to go to another forum.</P>,
    },
    {
      title: 'Contact us and complaints',
      body: (
        <>
          <P>Questions, problems or complaints? Contact {shop} and quote your Order ID if it is about an order. We will acknowledge your complaint within 2 working days and aim to resolve it within 30 days.</P>
          {(settings.phone || settings.email || settings.address) ? (
            <ul className="space-y-1 text-slate-700 mb-3">
              <li className="font-semibold">{shop}</li>
              {settings.phone && <li>Phone: <a href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`} className="text-amber-700 hover:underline">{settings.phone}</a></li>}
              {settings.email && <li>Email: <a href={`mailto:${settings.email}`} className="text-amber-700 hover:underline">{settings.email}</a></li>}
              {settings.address && <li className="whitespace-pre-line">Address: {settings.address}</li>}
            </ul>
          ) : (
            <P>Contact details are shown here once the shop adds them in its settings.</P>
          )}
        </>
      ),
    },
  ]

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-800">Terms &amp; Conditions</h1>
      <p className="text-sm text-slate-400 mt-1 mb-6">Last updated: {LAST_UPDATED}</p>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-8" aria-label="In short">
        <p className="font-semibold text-slate-800 mb-2">In short</p>
        <ul className="list-disc pl-5 space-y-1 text-slate-700 text-sm leading-relaxed">
          <li>You pay in cash when your order arrives (Cash on Delivery).</li>
          <li>Delivery is free.</li>
          <li>You can cancel online until we confirm your order. After that, please call us.</li>
          <li>If something is wrong with an item, tell us on the same day and we will replace it or refund it.</li>
          <li>We use your details only to run your account and deliver your orders. We do not sell them.</li>
        </ul>
        <p className="text-xs text-slate-500 mt-3">This summary is only a guide. The full terms below apply.</p>
      </div>

      {sections.map((s, i) => (
        <section key={s.title} aria-labelledby={`terms-${i + 1}`} className="mb-7">
          <h2 id={`terms-${i + 1}`} className="text-lg font-bold text-slate-800 mb-2">{i + 1}. {s.title}</h2>
          {s.body}
        </section>
      ))}

      <p className="mt-10 pt-6 border-t border-slate-100 text-sm text-slate-500">
        <Link to="/products" className="text-amber-700 hover:underline">← Back to shopping</Link>
      </p>
    </div>
  )
}
