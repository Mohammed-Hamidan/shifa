# SHIFA on shifa.com.ly

This preview is for synthetic mobile and browser testing. It runs on the current Windows PC. Keep the PC awake and connected while testing. All test users must sign in with their own SHIFA credentials. No separate Cloudflare Access login is configured.

1. Verify that you control shifa.com.ly and that the zone shows Active in Cloudflare. If needed, add the zone, review existing web and email records and use the assigned nameservers at the registrar. Do not overwrite an existing site.
2. Open Cloudflare Dashboard → Networking → Tunnels. Create a new Cloudflared tunnel for SHIFA. Choose Windows. The connector is already installed in PrivatePreview/tools. Copy the Windows cloudflared service install command or just its token. Do not paste the token into chat or into a source file.
3. Run Connect-Cloudflare.cmd. Paste it at the hidden prompt. The launcher extracts only the token and never executes the pasted text. This runs the connector in the foreground. Leave it running. No Windows service is installed.
4. Once the connector is healthy, add a published application route. Select shifa.com.ly and leave subdomain and path empty. Use HTTP and 127.0.0.1:8131 for the service. Leave the HTTP Host Header override empty. Do not route ports 8126, 8130 or 9131 to the Internet. Do not open firewall ports. Keep Cloudflare caching off for dynamic routes. Use HTTPS for the public URL.
5. Open https://shifa.com.ly/login on a phone over mobile data and verify the password form. Test patient sign-in, appointments and logout. Use the browser's Add to Home Screen feature where available. Until an external test succeeds, the public deployment is unverified.
6. Stop the connector with Ctrl+C when finished. Remove the published route in Cloudflare when retiring the preview. Start-Local.cmd reopens the same-device preview without starting a tunnel.

The owner-only directory PrivatePreview contains the runtime, SQLite database and generated initial credentials. Retrieve storage/initial-access.txt locally. Keep the passwords in a password manager and remove the initial file when finished. Never share the whole directory. The release ZIP excludes credentials and runtime data.

The Nginx gateway expects this specific host and the standard Cloudflare forwarding headers. Its FastCGI listener, the gateway itself and the local preview bind to loopback. This setup assumes a trusted local Windows account. It is intended for supervised trials. There is no always-on cloud host, automatic background service, unattended scheduler or external message delivery.

* [Domain activation](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)
* [Named tunnel setup](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/)
