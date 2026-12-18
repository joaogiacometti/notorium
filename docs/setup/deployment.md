# Deployment

## Authentication protection on Vercel

The app does not rate-limit password-bearing actions. Protection starts when
you publish the [Vercel Firewall rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rule-configuration).

1. Open **Firewall → Configure → New Rule** in the Vercel project.
2. Choose **Server Action Name → Is any of** and add all three actions to one rule.
   - `src/app/actions/auth.ts#loginAction`
   - `src/app/actions/auth.ts#signUpAction`
   - `src/app/actions/account.ts#deleteAccount`
3. Set **Rate Limit** to **Fixed Window**, **60 seconds**, **10 requests**,
   grouped by **IP Address**. All three actions share the limit.
4. Select **Too Many Requests (429)**, then **Save Rule → Review Changes → Publish**.

Verify the rule with a test account. From one IP address, submit 11 incorrect
login attempts within a single fixed window. Check the browser's Network tab
for HTTP 429 on the last request and confirm the rule matched in Firewall.

If you move or rename any of these Server Actions
([auth](../../src/app/actions/auth.ts), [account](../../src/app/actions/account.ts)),
check its deployed name, update the rule and repeat the test.
