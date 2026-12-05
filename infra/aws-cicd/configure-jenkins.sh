#!/usr/bin/env bash
set -euo pipefail

APP_PRIVATE_IP="${1:?APP_PRIVATE_IP required}"
GITHUB_REPO_URL="${2:-https://github.com/Saad-i514/Dump-Detection.git}"
KEY_FILE="${3:-/tmp/app-deploy-key.pem}"

if [ ! -f "${KEY_FILE}" ]; then
  echo "ERROR: SSH key file ${KEY_FILE} not found" >&2
  exit 1
fi

echo "==> Installing Jenkins Plugin Installation Manager & required plugins..."
systemctl stop jenkins

PLUGIN_MGR_JAR="/usr/local/bin/jenkins-plugin-manager.jar"
if [ ! -f "${PLUGIN_MGR_JAR}" ]; then
  curl -fsSL "https://github.com/jenkinsci/plugin-installation-manager-tool/releases/download/2.13.0/jenkins-plugin-manager-2.13.0.jar" \
    -o "${PLUGIN_MGR_JAR}"
fi

mkdir -p /var/lib/jenkins/plugins
java -jar "${PLUGIN_MGR_JAR}" \
  --war /usr/share/java/jenkins.war \
  --plugin-download-directory /var/lib/jenkins/plugins \
  --plugins \
    workflow-aggregator \
    git \
    github \
    ssh-agent \
    credentials-binding \
    plain-credentials \
    ssh-credentials \
    timestamper \
    configuration-as-code

chown -R jenkins:jenkins /var/lib/jenkins/plugins

echo "==> Generating Jenkins admin password & Groovy bootstrap script..."
ADMIN_PASS="$(openssl rand -hex 16)"
echo "${ADMIN_PASS}" > /root/jenkins-admin-pass
chmod 600 /root/jenkins-admin-pass

mkdir -p /var/lib/jenkins/init.groovy.d
KEY_CONTENT_B64="$(base64 -w0 "${KEY_FILE}")"

cat > /var/lib/jenkins/init.groovy.d/01-roadwatch-setup.groovy <<GROOVY
import jenkins.model.*
import jenkins.install.InstallState
import hudson.security.*
import com.cloudbees.plugins.credentials.*
import com.cloudbees.plugins.credentials.domains.*
import com.cloudbees.jenkins.plugins.sshcredentials.impl.*
import org.jenkinsci.plugins.plaincredentials.impl.StringCredentialsImpl
import hudson.util.Secret
import org.jenkinsci.plugins.workflow.job.WorkflowJob
import org.jenkinsci.plugins.workflow.cps.CpsScmFlowDefinition
import hudson.plugins.git.*
import com.cloudbees.jenkins.GitHubPushTrigger

def instance = Jenkins.getInstance()

// 1. Configure admin user & security realm
def hudsonRealm = new HudsonPrivateSecurityRealm(false)
if (hudsonRealm.getUser("admin") == null) {
    hudsonRealm.createAccount("admin", "${ADMIN_PASS}")
}
instance.setSecurityRealm(hudsonRealm)

def strategy = new FullControlOnceLoggedInAuthorizationStrategy()
strategy.setAllowAnonymousRead(false)
instance.setAuthorizationStrategy(strategy)
instance.setInstallState(InstallState.INITIAL_SETUP_COMPLETED)

// 2. Configure Jenkins credentials (SSH key + App EC2 host)
def domain = Domain.global()
def store = instance.getExtensionList('com.cloudbees.plugins.credentials.SystemCredentialsProvider')[0].getStore()

String privateKey = new String(java.util.Base64.decoder.decode("${KEY_CONTENT_B64}"), "UTF-8")
def sshCred = new BasicSSHUserPrivateKey(
    CredentialsScope.GLOBAL,
    "app-ec2-ssh-key",
    "ubuntu",
    new BasicSSHUserPrivateKey.DirectEntryPrivateKeySource(privateKey),
    "",
    "SSH key for deploying to Application EC2"
)

def hostCred = new StringCredentialsImpl(
    CredentialsScope.GLOBAL,
    "app-ec2-host",
    "Private IP of RoadWatch Application EC2",
    Secret.fromString("${APP_PRIVATE_IP}")
)

def upsert = { cred ->
    def existing = store.getCredentials(domain).find { it.id == cred.id }
    if (existing != null) {
        store.updateCredentials(domain, existing, cred)
    } else {
        store.addCredentials(domain, cred)
    }
}
upsert(sshCred)
upsert(hostCred)

// 3. Create Pipeline Job: roadwatch-cicd
String jobName = "roadwatch-cicd"
WorkflowJob job = instance.getItem(jobName)
if (job == null) {
    job = instance.createProject(WorkflowJob.class, jobName)
}
def scm = new GitSCM(
    [new UserRemoteConfig("${GITHUB_REPO_URL}", null, null, null)],
    [new BranchSpec("*/main")],
    false,
    Collections.emptyList(),
    null,
    null,
    Collections.emptyList()
)
def flowDef = new CpsScmFlowDefinition(scm, "Jenkinsfile")
flowDef.setLightweight(true)
job.setDefinition(flowDef)
job.addTrigger(new GitHubPushTrigger())
job.save()

instance.save()
println("==> RoadWatch Jenkins Groovy setup completed successfully.")
GROOVY

chown -R jenkins:jenkins /var/lib/jenkins/init.groovy.d
rm -f "${KEY_FILE}"

# Disable setup wizard in systemd override
mkdir -p /etc/systemd/system/jenkins.service.d
cat > /etc/systemd/system/jenkins.service.d/override.conf <<'EOF'
[Service]
Environment="JAVA_OPTS=-Djava.awt.headless=true -Djenkins.install.runSetupWizard=false -Xmx768m"
EOF

systemctl daemon-reload
systemctl start jenkins

echo "==> Waiting for Jenkins HTTP 200 on port 8080..."
for i in $(seq 1 40); do
  code="$(curl -s -o /dev/null -w '%{http_code}' -u "admin:${ADMIN_PASS}" http://127.0.0.1:8080/api/json || true)"
  if [ "${code}" = "200" ]; then
    echo "==> Jenkins is UP and authenticated (HTTP 200)."
    # Remove init script containing one-time key material now that credentials are persisted
    rm -f /var/lib/jenkins/init.groovy.d/01-roadwatch-setup.groovy
    exit 0
  fi
  sleep 3
done

echo "ERROR: Jenkins did not become ready in time." >&2
journalctl -u jenkins -n 40 --no-pager >&2 || true
exit 1
