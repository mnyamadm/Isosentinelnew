export interface NoteTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  html: string;
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'threat-brief',
    name: 'Cyber Threat Intelligence Brief',
    category: 'Threat Intel',
    description: 'Executive summary, attack vectors, IOCs, and defensive mitigations.',
    html: `<h1>Threat Intelligence Briefing</h1>
<p><strong>Classification:</strong> TLP:CLEAR &nbsp;|&nbsp; <strong>Severity:</strong> High</p>
<h2>1. Executive Overview</h2>
<p>Summarize the adversary campaign, targeted sectors, and primary business impact in concise operational language.</p>
<h2>2. Attack Chain &amp; TTPs</h2>
<ul>
  <li><strong>Initial Access:</strong> Describe phishing, exposed service, or supply-chain vector.</li>
  <li><strong>Execution &amp; Persistence:</strong> Document observed scripts, scheduled tasks, or registry changes.</li>
  <li><strong>Lateral Movement:</strong> Detail credential harvesting and pivoting paths.</li>
</ul>
<blockquote><strong>Analyst Advisory:</strong> Prioritize patching perimeter appliances and auditing privileged service accounts before deploying detection signatures.</blockquote>
<h2>3. Indicators &amp; Telemetry</h2>
<table>
  <thead><tr><th>Indicator Type</th><th>Observable Pattern</th><th>Detection Source</th></tr></thead>
  <tbody>
    <tr><td>Network</td><td>Suspicious outbound TLS beacon</td><td>Firewall / Zeek</td></tr>
    <tr><td>Endpoint</td><td>Encoded PowerShell parent-child anomaly</td><td>EDR Telemetry</td></tr>
  </tbody>
</table>
<h2>4. Remediation Checklist</h2>
<ol>
  <li>Isolate affected endpoints and revoke active session tokens.</li>
  <li>Block verified command-and-control destinations at egress proxies.</li>
  <li>Validate MFA enforcement across all administrative consoles.</li>
</ol>`,
  },
  {
    id: 'lab-walkthrough',
    name: 'Hands-On Lab Walkthrough',
    category: 'Practical Lab',
    description: 'Structured environment setup, step-by-step commands, and verification flags.',
    html: `<h1>Practical Security Lab Guide</h1>
<p><strong>Lab Objectives:</strong> Practice reconnaissance, vulnerability validation, and hardening verification inside an isolated sandbox.</p>
<h2>1. Target Environment &amp; Prerequisites</h2>
<ul>
  <li>Isolated lab subnet configured with snapshot recovery enabled.</li>
  <li>Terminal workstation with packet capture and diagnostic utilities.</li>
</ul>
<h2>2. Step-by-Step Procedure</h2>
<ol>
  <li>Inspect listening sockets and verify baseline service exposure:</li>
</ol>
<pre><code>ss -tulnp
sudo iptables -L -v -n</code></pre>
<ol start="2">
  <li>Audit authentication logs for anomalous retry patterns:</li>
</ol>
<pre><code>sudo journalctl -u ssh --since "1 hour ago"</code></pre>
<h2>3. Verification &amp; Key Takeaways</h2>
<blockquote>Only run active probing tools inside authorized training environments owned or explicitly scoped for testing.</blockquote>`,
  },
  {
    id: 'network-arch',
    name: 'Network Security Architecture',
    category: 'Networking',
    description: 'Zero-trust segmentation, firewall zones, and encrypted transport controls.',
    html: `<h1>Zero-Trust Network Architecture</h1>
<h2>1. Core Design Principles</h2>
<p>Modern enterprise infrastructure eliminates implicit trust based on physical or VLAN location.</p>
<h2>2. Segmentation Matrix</h2>
<table>
  <thead><tr><th>Zone</th><th>Trust Level</th><th>Allowed Protocols</th><th>Inspection Control</th></tr></thead>
  <tbody>
    <tr><td>DMZ / Edge</td><td>Untrusted</td><td>HTTPS (443)</td><td>WAF + Reverse Proxy</td></tr>
    <tr><td>Application Tier</td><td>Restricted</td><td>mTLS Internal API</td><td>Micro-segmentation Policy</td></tr>
    <tr><td>Data Vault</td><td>High Assurance</td><td>Encrypted DB Port</td><td>IAM + Private Endpoint</td></tr>
  </tbody>
</table>
<h2>3. Defense-in-Depth Summary</h2>
<ul>
  <li>Enforce mutual TLS between microservices.</li>
  <li>Log all East-West denied flows to centralized SIEM storage.</li>
</ul>`,
  },
  {
    id: 'ctf-writeup',
    name: 'CTF Challenge Writeup',
    category: 'Red Team',
    description: 'Challenge briefing, enumeration findings, exploit path, and patch fix.',
    html: `<h1>CTF Writeup &amp; Root Cause Analysis</h1>
<p><strong>Difficulty:</strong> Intermediate &nbsp;|&nbsp; <strong>Domain:</strong> Application Security</p>
<h2>1. Reconnaissance</h2>
<p>Document open ports, HTTP headers, technology fingerprints, and discovered endpoints.</p>
<h2>2. Vulnerability Discovery</h2>
<p>Explain the exact flaw in logic, input handling, or authorization enforcement.</p>
<pre><code># Example diagnostic payload
curl -i -s https://lab.local/api/health</code></pre>
<h2>3. Defensive Remediation</h2>
<blockquote>Always resolve root authorization checks on the server rather than hiding UI controls on the client.</blockquote>`,
  },
  {
    id: 'secure-coding',
    name: 'Secure Coding Standard',
    category: 'AppSec',
    description: 'Input validation, parameterized queries, output encoding, and auth checks.',
    html: `<h1>Secure Software Engineering Standard</h1>
<h2>1. Input Validation &amp; Schema Enforcement</h2>
<ul>
  <li>Validate type, length, format, and allow-listed enum values on the server boundary.</li>
  <li>Reject malformed payloads with clear HTTP 400 status codes.</li>
</ul>
<h2>2. Authentication &amp; Access Control</h2>
<ol>
  <li>Verify cryptographic session tokens on every protected route.</li>
  <li>Enforce resource ownership and role checks before mutating records.</li>
</ol>
<h2>3. Safe Rendering Guidelines</h2>
<p>Render untrusted text strictly through safe framework bindings or structured DOM allow-lists.</p>`,
  },
  {
    id: 'incident-playbook',
    name: 'SOC Incident Response Playbook',
    category: 'Blue Team',
    description: 'PICERL lifecycle: Preparation, Identification, Containment, Eradication, Recovery.',
    html: `<h1>Incident Response Playbook (PICERL)</h1>
<h2>1. Preparation &amp; Triage</h2>
<p>Confirm alert fidelity, affected asset criticality, and escalation contacts.</p>
<h2>2. Containment Strategy</h2>
<ul>
  <li><strong>Short-Term:</strong> Network isolation via EDR host containment.</li>
  <li><strong>Identity:</strong> Revoke refresh tokens and reset compromised credentials.</li>
</ul>
<h2>3. Eradication &amp; Recovery</h2>
<ol>
  <li>Remove unauthorized persistence artifacts and re-image compromised hosts if integrity is uncertain.</li>
  <li>Monitor telemetry closely for 72 hours post-restoration.</li>
</ol>`,
  },
  {
    id: 'owasp-deep-dive',
    name: 'OWASP Top 10 Deep Dive',
    category: 'Web Security',
    description: 'Vulnerability mechanics, vulnerable vs. secure examples, and testing guidance.',
    html: `<h1>OWASP Vulnerability Deep Dive</h1>
<h2>1. Risk Mechanism</h2>
<p>Broken Access Control occurs when users can act outside their intended permissions across API endpoints or object identifiers.</p>
<h2>2. Vulnerable vs. Hardened Pattern</h2>
<table>
  <thead><tr><th>Pattern</th><th>Risk Assessment</th></tr></thead>
  <tbody>
    <tr><td>Trusting client-supplied role flags</td><td>Critical Privilege Escalation</td></tr>
    <tr><td>Verifying signed claims &amp; database rules</td><td>Enforced Defense-in-Depth</td></tr>
  </tbody>
</table>`,
  },
  {
    id: 'crypto-lab',
    name: 'Applied Cryptography Module',
    category: 'Cryptography',
    description: 'Symmetric encryption, AEAD, hashing, key rotation, and common pitfalls.',
    html: `<h1>Applied Cryptography &amp; Data Protection</h1>
<h2>1. Authenticated Encryption (AEAD)</h2>
<p>Use modern authenticated ciphers such as AES-256-GCM to guarantee both confidentiality and tamper detection.</p>
<h2>2. Password &amp; Key Management</h2>
<ul>
  <li>Never store plaintext secrets or reusable IV/nonce pairs.</li>
  <li>Hash credentials with adaptive memory-hard functions (Argon2id / bcrypt).</li>
</ul>`,
  },
  {
    id: 'os-fundamentals',
    name: 'Operating Systems Internals',
    category: 'Systems',
    description: 'Kernel space vs. user space, system calls, memory paging, and permissions.',
    html: `<h1>Operating System Security &amp; Internals</h1>
<h2>1. Kernel vs. User Space</h2>
<p>Hardware isolation rings prevent user-mode applications from directly modifying kernel memory or device registers.</p>
<h2>2. Process &amp; Memory Isolation</h2>
<ul>
  <li>Virtual memory paging assigns isolated address tables per running process.</li>
  <li>ASLR and DEP mitigate memory corruption exploitation techniques.</li>
</ul>`,
  },
  {
    id: 'study-guide',
    name: 'Exam & Certification Study Guide',
    category: 'Curriculum',
    description: 'Key definitions, comparison table, and self-check review prompts.',
    html: `<h1>Module Study &amp; Revision Guide</h1>
<h2>1. Core Terminology</h2>
<p>Review essential concepts and operational definitions before attempting the module certification assessment.</p>
<h2>2. Quick Comparison Matrix</h2>
<table>
  <thead><tr><th>Concept</th><th>Primary Purpose</th><th>Key Control</th></tr></thead>
  <tbody>
    <tr><td>Authentication</td><td>Verify Identity</td><td>MFA / Signed Tokens</td></tr>
    <tr><td>Authorization</td><td>Enforce Permissions</td><td>RBAC / Security Rules</td></tr>
  </tbody>
</table>
<h2>3. Pre-Assessment Readiness</h2>
<ul>
  <li>Confirm you understand practical remediation steps, not just definitions.</li>
  <li>Review attached reference documents prior to launching the exam.</li>
</ul>`,
  },
];
