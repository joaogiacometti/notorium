# Deployment

## Authentication protection on Vercel

The app does not rate-limit authentication actions. Protection starts when
you publish the [Vercel Firewall rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rule-configuration).

1. Open **Firewall → Rules → Add Rule** in the Vercel project.
2. Add two conditions combined with **AND**:
   - **Request Method → Equals → `POST`**
   - **Request Path → Is any of →** `/login`, `/signup`
3. Set **Rate Limit** to **Fixed Window**, **60 seconds**, **10 requests**,
   grouped by **IP Address**. Both routes share the limit.
4. Select **Too Many Requests (429)**, then **Save Rule → Review Changes → Publish**.

`loginAction` and `signUpAction` are only registered on `/login` and `/signup`,
so matching `POST` on those paths covers both without relying on Vercel's
`Server Action Name` matcher (which runs after `proxy.ts` and did not match on
Next.js 16.5). `deleteAccount` is not covered by this rule because it can be
invoked from any authenticated route, and already requires an approved session
and the current password.

Verify the rule with a test account. From one IP address, submit 11 incorrect
login attempts within a single fixed window. Check the browser's Network tab
for HTTP 429 on the last request and confirm the rule matched in Firewall.

If you move or rename the `/login` or `/signup` routes, update the rule and
repeat the test.
