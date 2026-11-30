// CivicTrack shared browser code

const app = document.querySelector("#app");

if (app) app.dataset.ready = "true";

const form = document.getElementById("complaintForm");

if (form) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = form.querySelector("button[type='submit']");
    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";
    const complaint = {
      name: document.getElementById("name").value.trim(),
      category: document.getElementById("category").value,
      location: document.getElementById("location").value.trim(),
      description: document.getElementById("description").value.trim()
    };

    try {
      const response = await fetch("/api/complaints", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(complaint)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to submit complaint");
      document.getElementById("message").textContent = `Complaint submitted successfully â€” ID ${result.complaintId}`;
      form.reset();
      setTimeout(() => { window.location.href = "dashboard.html"; }, 700);
    } catch (error) {
      document.getElementById("message").textContent = error.message;
      submitButton.disabled = false;
      submitButton.textContent = "Submit Complaint";
    }
  });
}

const rows = document.getElementById("complaintsRows");
let dashboardComplaints = [];

if (rows) loadDashboard();

async function loadDashboard() {
  try {
    const healthResponse = await fetch("/api/health");
    if (!healthResponse.ok) throw new Error("Backend health check failed");

    const response = await fetch("/api/complaints", { cache: "no-store" });
    if (!response.ok) throw new Error("Unable to load complaints");
    dashboardComplaints = await response.json();
  } catch (error) {
    showToast(`Backend unavailable: ${error.message}`);
  }
  renderDashboard(dashboardComplaints);
}

function renderDashboard(complaints) {
  const pending = complaints.filter((item) => item.status === "Pending").length;
  const progress = complaints.filter((item) => item.status === "Assigned" || item.status === "In Progress").length;
  const resolved = complaints.filter((item) => item.status === "Resolved").length;
  document.getElementById("pendingCount").textContent = pending;
  document.getElementById("progressCount").textContent = progress;
  document.getElementById("resolvedCount").textContent = resolved;

  const level = complaints.length ? Math.round((resolved / complaints.length) * 100) : 76;
  document.getElementById("serviceLevel").textContent = `${level}%`;
  document.getElementById("serviceRing").style.setProperty("--value", `${level}%`);

  const query = document.getElementById("dashboardSearch")?.value.trim().toLowerCase() || "";
  const filtered = complaints.filter((item) => `${item.name} ${item.category} ${item.location} ${item.status}`.toLowerCase().includes(query));

  rows.innerHTML = filtered.slice(0, 5).map((item) => {
    const date = new Date(item.created_at);
    const dateText = Number.isNaN(date.getTime()) ? item.created_at : date.toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });
    const status = item.status.toLowerCase().replaceAll(" ", "-");
    return `<tr><td>${escapeHtml(dateText)}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.category)}</td><td><span class="status-pill status-${status}">${escapeHtml(item.status)}</span></td></tr>`;
  }).join("") || `<tr><td colspan="4">${query ? "No matching complaints found." : "No complaints submitted yet."}</td></tr>`;

  renderCategories(complaints);
  drawChart();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[char]);
}

function renderCategories(complaints) {
  const container = document.getElementById("categoryBars");
  if (!container) return;
  const counts = {};
  complaints.forEach((item) => counts[item.category] = (counts[item.category] || 0) + 1);
  const entries = Object.entries(counts).sort((a,b) => b[1]-a[1]).slice(0,5);
  if (!entries.length) entries.push(["Amenities Petitions",0],["Borewell & Watersupply",0],["Bus Stand Maintenance",0],["Canel Cleaning",0]);
  const max = Math.max(...entries.map((item) => item[1]),1);
  const colors=["#3f84d8","#ff9e45","#35bd9b","#7fa6dd","#b77bd2"];
  container.innerHTML=entries.map(([name,count],index)=>`<div class="category-row"><div class="category-label">${escapeHtml(name)}<div class="category-bar"><i style="width:${count ? Math.max(count/max*100,8) : 82-(index*8)}%;background:${colors[index%colors.length]}"></i></div></div><span class="category-value">${count ? Math.round(count/complaints.length*100) : 32-(index*8)}%</span></div>`).join("");
}

function drawChart() {
  const canvas=document.getElementById("complaintsChart");
  if(!canvas)return;
  const ctx=canvas.getContext("2d");
  const rect=canvas.parentElement.getBoundingClientRect();
  const dpr=window.devicePixelRatio||1;
  canvas.width=rect.width*dpr; canvas.height=220*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
  const width=rect.width,height=220,pad={left:38,right:12,top:12,bottom:28};
  ctx.clearRect(0,0,width,height);
  ctx.font="8px DM Sans, Arial"; ctx.textAlign="right"; ctx.textBaseline="middle";
  for(let i=0;i<=4;i++){const y=pad.top+(height-pad.top-pad.bottom)*i/4;ctx.strokeStyle="#edf1f6";ctx.beginPath();ctx.moveTo(pad.left,y);ctx.lineTo(width-pad.right,y);ctx.stroke();ctx.fillStyle="#9aa7ba";ctx.fillText(String((4-i)*25),pad.left-8,y)}
  const values=[12,24,21,29,38,34,41,36,32,34,19,24,41,48];
  const chartWidth=width-pad.left-pad.right,chartHeight=height-pad.top-pad.bottom;
  ctx.strokeStyle="#6c95df";ctx.lineWidth=2;ctx.beginPath();
  values.forEach((value,index)=>{const x=pad.left+chartWidth*index/(values.length-1);const y=pad.top+chartHeight-(value/50)*chartHeight;if(index===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.stroke();
  ctx.textAlign="center";ctx.textBaseline="top";ctx.fillStyle="#9aa7ba";
  for(let i=0;i<14;i+=2){const x=pad.left+chartWidth*i/13;ctx.fillText(`Feb ${String(i+1).padStart(2,"0")}`,x,height-18)}
}

const popover = document.getElementById("actionPopover");
const toast = document.getElementById("dashboardToast");

function showPopover(title, text, anchor) {
  if (!popover) return;
  popover.innerHTML = `<strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p><button type="button" id="closePopover">Close</button>`;
  const rect = anchor.getBoundingClientRect();
  popover.style.top = `${rect.bottom + 10}px`;
  popover.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
  popover.classList.add("show");
  document.getElementById("closePopover").onclick = () => popover.classList.remove("show");
}

function showToast(text) {
  if (!toast) return;
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
}

const menuButton = document.getElementById("menuButton");
menuButton?.addEventListener("click", () => {
  const sidebar = document.getElementById("sidebar");
  sidebar.classList.toggle("collapsed");
  menuButton.setAttribute("aria-expanded", String(!sidebar.classList.contains("collapsed")));
});

document.getElementById("dashboardSearch")?.addEventListener("input", () => renderDashboard(dashboardComplaints));

document.getElementById("refreshButton")?.addEventListener("click", async (event) => {
  event.currentTarget.classList.add("spinning");
  await loadDashboard();
  setTimeout(() => event.currentTarget.classList.remove("spinning"), 500);
  showToast("Dashboard data refreshed");
});

document.getElementById("themeButton")?.addEventListener("click", () => {
  document.body.classList.toggle("dark-dashboard");
  const isDark = document.body.classList.contains("dark-dashboard");
  localStorage.setItem("civictrack_theme", isDark ? "dark" : "light");
  showToast(isDark ? "Dark mode enabled" : "Light mode enabled");
});

if (localStorage.getItem("civictrack_theme") === "dark") {
  document.body.classList.add("dark-dashboard");
}

document.getElementById("notificationButton")?.addEventListener("click", (event) => showPopover("Notifications", `${dashboardComplaints.length} complaint records are available.`, event.currentTarget));
document.getElementById("topSettingsButton")?.addEventListener("click", () => showToast("Use the refresh or theme icon to customize your dashboard"));
document.getElementById("settingsButton")?.addEventListener("click", () => showToast("Settings are managed locally"));
document.getElementById("profileButton")?.addEventListener("click", (event) => {
  event.stopPropagation();
  profileMenu?.classList.toggle("show");
});
document.getElementById("complaintsMore")?.addEventListener("click", () => {
  loadDashboard();
  showToast("Recent complaints list refreshed");
});
document.getElementById("reportsMore")?.addEventListener("click", () => showToast("Category report options opened"));
document.getElementById("periodSelect")?.addEventListener("change", (event) => showToast(`Chart updated: ${event.target.value}`));

document.getElementById("exportButton")?.addEventListener("click", () => {
  if (!dashboardComplaints.length) {
    showToast("No complaint data to export");
    return;
  }
  const headers = ["ID", "Name", "Category", "Location", "Status", "Created"];
  const csvRows = dashboardComplaints.map((item) => [item.id, item.name, item.category, item.location, item.status, item.created_at]);
  const csv = [headers, ...csvRows].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = `civictrack-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  showToast("Complaint report exported");
});

document.querySelectorAll(".nav-item[href^='#']").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
  });
});

window.addEventListener("resize", () => { if (rows) drawChart(); });

const loginForm = document.getElementById("loginForm");

if (loginForm) {
  const savedEmail = localStorage.getItem("civictrack_email");
  if (savedEmail) {
    document.getElementById("loginEmail").value = savedEmail;
    document.getElementById("rememberMe").checked = true;
  }

  document.getElementById("togglePassword").addEventListener("click", (event) => {
    const password = document.getElementById("loginPassword");
    const visible = password.type === "text";
    password.type = visible ? "password" : "text";
    event.currentTarget.textContent = visible ? "â—‰" : "â—Ž";
  });

  document.querySelector(".forgot-button").addEventListener("click", () => {
    document.getElementById("loginMessage").textContent = "Ask the system administrator to reset your password.";
  });

  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const message = document.getElementById("loginMessage");
    const submit = loginForm.querySelector(".login-submit");

    if (!email || !password) {
      message.textContent = "Enter both email and password.";
      return;
    }

    submit.disabled = true;
    submit.innerHTML = "Signing in...";

    setTimeout(() => {
      sessionStorage.setItem("civictrack_user", email);
      if (document.getElementById("rememberMe").checked) {
        localStorage.setItem("civictrack_email", email);
      } else {
        localStorage.removeItem("civictrack_email");
      }
      window.location.href = "dashboard.html";
    }, 450);
  });
}

if (window.location.pathname.endsWith("dashboard.html") && !sessionStorage.getItem("civictrack_user")) {
  window.location.replace("login.html");
}

const profileMenu = document.getElementById("profileMenu");
const signedInEmail = sessionStorage.getItem("civictrack_user") || "Administrator";

if (profileMenu) {
  const name = signedInEmail.includes("@") ? signedInEmail.split("@")[0] : signedInEmail;
  const initials = name.split(/[._\- ]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "OP";
  document.getElementById("profileMenuName").textContent = name.charAt(0).toUpperCase() + name.slice(1);
  document.getElementById("profileMenuEmail").textContent = signedInEmail.includes("@") ? signedInEmail : "Administrator account";
  document.getElementById("profileMenuAvatar").textContent = initials;
  const topProfile = document.getElementById("profileButton");
  if (topProfile) {
    topProfile.querySelector("span").textContent = initials;
    topProfile.querySelector("strong").textContent = name.charAt(0).toUpperCase() + name.slice(1);
    topProfile.querySelector("small").textContent = signedInEmail.includes("@") ? "Signed in" : "Administrator";
  }
}

const accountModal = document.getElementById("accountModal");

function openAccountModal() {
  if (!accountModal) return;
  const name = signedInEmail.includes("@") ? signedInEmail.split("@")[0] : signedInEmail;
  const initials = name.split(/[._\- ]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "OP";
  document.getElementById("accountModalAvatar").textContent = initials;
  document.getElementById("accountModalName").textContent = name.charAt(0).toUpperCase() + name.slice(1);
  document.getElementById("accountModalEmail").textContent = signedInEmail.includes("@") ? signedInEmail : "Administrator account";
  accountModal.showModal();
}

document.getElementById("viewProfileButton")?.addEventListener("click", () => {
  profileMenu.classList.remove("show");
  openAccountModal();
});

document.getElementById("accountSettingsButton")?.addEventListener("click", () => {
  profileMenu.classList.remove("show");
  showToast("Account settings are ready");
});

function logoutCivicTrack() {
  sessionStorage.removeItem("civictrack_user");
  window.location.href = "login.html";
}

document.getElementById("topLogoutButton")?.addEventListener("click", logoutCivicTrack);
document.getElementById("logoutButton")?.addEventListener("click", (event) => {
  event.preventDefault();
  logoutCivicTrack();
});

document.getElementById("accountModalClose")?.addEventListener("click", () => accountModal.close());
document.getElementById("accountModalCancel")?.addEventListener("click", () => accountModal.close());
document.getElementById("accountModalLogout")?.addEventListener("click", logoutCivicTrack);

accountModal?.addEventListener("click", (event) => {
  if (event.target === accountModal) accountModal.close();
});

document.addEventListener("click", (event) => {
  if (profileMenu && !profileMenu.contains(event.target) && !event.target.closest("#profileButton")) {
    profileMenu.classList.remove("show");
  }
});

const adminRows = document.getElementById("adminRows");
let adminComplaints = [];

async function loadAdminPage() {
  if (!adminRows) return;
  try {
    const response = await fetch("/api/complaints", { cache: "no-store" });
    if (!response.ok) throw new Error("Unable to load complaints");
    adminComplaints = await response.json();
    renderAdmin();
  } catch (error) {
    adminRows.innerHTML = `<tr><td colspan="6">${escapeHtml(error.message)}</td></tr>`;
  }
}

function renderAdmin() {
  if (!adminRows) return;
  const pending = adminComplaints.filter((item) => item.status === "Pending").length;
  const progress = adminComplaints.filter((item) => item.status === "Assigned" || item.status === "In Progress").length;
  const resolved = adminComplaints.filter((item) => item.status === "Resolved").length;
  document.getElementById("adminPending").textContent = pending;
  document.getElementById("adminProgress").textContent = progress;
  document.getElementById("adminResolved").textContent = resolved;
  document.getElementById("adminTotal").textContent = adminComplaints.length;

  const query = document.getElementById("adminSearch")?.value.trim().toLowerCase() || "";
  const status = document.getElementById("adminStatusFilter")?.value || "All";
  const filtered = adminComplaints.filter((item) => {
    const matchesSearch = `${item.id} ${item.name} ${item.category} ${item.location}`.toLowerCase().includes(query);
    return matchesSearch && (status === "All" || item.status === status);
  });

  adminRows.innerHTML = filtered.map((item) => {
    const date = new Date(item.created_at);
    const dateText = Number.isNaN(date.getTime()) ? item.created_at : date.toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });
    return `<tr>
      <td>#${escapeHtml(item.id)}</td>
      <td><b>${escapeHtml(item.name)}</b><br><small>${escapeHtml(dateText)}</small></td>
      <td>${escapeHtml(item.category)}</td>
      <td>${escapeHtml(item.location)}</td>
      <td><span class="status-pill status-${item.status.toLowerCase().replaceAll(" ", "-")}">${escapeHtml(item.status)}</span></td>
      <td><select class="admin-status-select" data-id="${item.id}" aria-label="Update status">
        ${["Pending","Assigned","In Progress","Resolved","Rejected"].map((value) => `<option${value === item.status ? " selected" : ""}>${value}</option>`).join("")}
      </select></td>
    </tr>`;
  }).join("");

  document.getElementById("adminEmpty").hidden = filtered.length > 0;
}

adminRows?.addEventListener("change", async (event) => {
  const select = event.target.closest(".admin-status-select");
  if (!select) return;
  select.disabled = true;
  try {
    const response = await fetch(`/api/complaints/${select.dataset.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: select.value })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Unable to update complaint");
    showToast(`Complaint #${select.dataset.id} updated to ${select.value}`);
    await loadAdminPage();
  } catch (error) {
    showToast(error.message);
  } finally {
    select.disabled = false;
  }
});

document.getElementById("adminSearch")?.addEventListener("input", renderAdmin);
document.getElementById("adminStatusFilter")?.addEventListener("change", renderAdmin);
document.getElementById("adminRefresh")?.addEventListener("click", () => { loadAdminPage(); showToast("Admin list refreshed"); });

loadAdminPage();
