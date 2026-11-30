(function() {
    const materialsGrid = document.getElementById("materialsGrid");
    const borrowPopup = document.getElementById("borrow-request-popup");
    const borrowForm = document.getElementById("borrowRequestForm");
    const borrowTitle = document.getElementById("borrowRequestMaterialTitle");
    const borrowFields = document.getElementById("borrowRequestFields");
    const borrowLoginPrompt = document.getElementById("borrowRequestLoginPrompt");
    const borrowMessage = document.getElementById("borrowRequestMessage");
    const borrowNote = document.getElementById("borrowRequestNote");
    const borrowSubmitButton = document.getElementById("submitBorrowRequestBtn");
    const closeBorrowButton = document.getElementById("closeBorrowRequestBtn");
    const cancelBorrowButton = document.getElementById("cancelBorrowRequestBtn");
    const materialsStatus = document.getElementById("materialsStatus");
    const receivedRequestsList = document.getElementById("receivedBorrowRequests");
    const submittedRequestsList = document.getElementById("submittedBorrowRequests");
    const dashboardFeedback = document.getElementById("borrowDashboardFeedback");
    const approvedBorrowersList = document.getElementById("approvedBorrowersList");
    const borrowerNameCache = new Map();
    const materialTitleCache = new Map();
    let activeMaterial = null;
    let receivedRequests = [];
    let approvedBorrowers = [];
    let submittingBorrowRequest = false;
    let updatingRequest = false;

    function errorDetails(error) {
        const message = error && typeof error.message === "string"
            ? error.message
            : "An unexpected Supabase error occurred.";
        const code = error && error.code ? " (code " + error.code + ")" : "";
        const hint = error && error.hint ? " " + error.hint : "";
        return message + code + hint;
    }

    function actionErrorDetails(error, action) {
        const message = error && typeof error.message === "string" ? error.message : "";
        if (error && (error.code === "42501" || /row-level security|permission denied/i.test(message))) {
            return "Supabase denied permission to " + action
                + ". Check the material_requests table grants and existing RLS policy. Details: "
                + errorDetails(error);
        }

        return errorDetails(error);
    }

    function showBorrowMessage(message, type) {
        if (!borrowMessage) {
            return;
        }

        borrowMessage.textContent = message;
        borrowMessage.className = "form-message " + (type || "");
        borrowMessage.hidden = !message;
    }

    function showMaterialListStatus(message, type) {
        if (!materialsStatus) {
            return;
        }

        materialsStatus.textContent = message;
        materialsStatus.className = "material-status-message " + (type || "");
        materialsStatus.hidden = !message;
    }

    function closeBorrowPopup() {
        if (!borrowPopup) {
            return;
        }

        borrowPopup.classList.remove("popup-open");
        borrowPopup.setAttribute("aria-hidden", "true");
        if (borrowForm) {
            borrowForm.reset();
        }
        if (borrowFields) {
            borrowFields.hidden = true;
        }
        if (borrowLoginPrompt) {
            borrowLoginPrompt.hidden = true;
        }
        showBorrowMessage("", "");
        activeMaterial = null;
    }

    async function getCurrentUser() {
        if (!window.hiraSupabase || !window.hiraSupabase.auth) {
            throw new Error("Supabase authentication is unavailable.");
        }

        const result = await window.hiraSupabase.auth.getSession();
        if (result.error) {
            throw result.error;
        }

        const session = result.data ? result.data.session : null;
        return session ? session.user : null;
    }

    async function openBorrowPopup(card) {
        activeMaterial = {
            id: card.dataset.materialId,
            ownerId: card.dataset.ownerId,
            title: card.querySelector(".material-info h3")
                ? card.querySelector(".material-info h3").textContent
                : "This material"
        };

        if (!activeMaterial.id || !activeMaterial.ownerId) {
            showMaterialListStatus("This material is missing its owner or ID. Please refresh and try again.", "error");
            return;
        }

        showMaterialListStatus("", "");
        borrowTitle.textContent = activeMaterial.title;
        borrowFields.hidden = true;
        borrowLoginPrompt.hidden = true;
        showBorrowMessage("Checking your sign-in...", "");
        borrowPopup.classList.add("popup-open");
        borrowPopup.setAttribute("aria-hidden", "false");

        try {
            const user = await getCurrentUser();
            if (!user) {
                borrowLoginPrompt.hidden = false;
                showBorrowMessage("", "");
                return;
            }

            if (user.id === activeMaterial.ownerId) {
                showBorrowMessage("You cannot request to borrow your own material.", "error");
                return;
            }

            borrowFields.hidden = false;
            showBorrowMessage("", "");
            borrowNote.focus();
        } catch (error) {
            console.error("Unable to check the borrower's sign-in:", error);
            showBorrowMessage("Unable to check your sign-in: " + errorDetails(error), "error");
        }
    }

    async function submitBorrowRequest(event) {
        event.preventDefault();
        if (!activeMaterial || submittingBorrowRequest) {
            return;
        }

        const message = borrowNote.value.trim();
        if (!message) {
            showBorrowMessage("Enter a message for the material owner.", "error");
            borrowNote.focus();
            return;
        }

        submittingBorrowRequest = true;
        borrowSubmitButton.disabled = true;
        borrowSubmitButton.textContent = "Submitting...";
        showBorrowMessage("", "");
        showMaterialListStatus("", "");

        try {
            const user = await getCurrentUser();
            if (!user) {
                borrowFields.hidden = true;
                borrowLoginPrompt.hidden = false;
                return;
            }

            const materialResult = await window.hiraSupabase
                .from("materials")
                .select("id, user_id, title, status")
                .eq("id", activeMaterial.id)
                .maybeSingle();

            if (materialResult.error) {
                throw materialResult.error;
            }

            const material = materialResult.data;
            if (!material || material.status !== "available") {
                borrowFields.hidden = true;
                showBorrowMessage("This material is no longer available to borrow.", "error");
                return;
            }

            if (material.user_id === user.id) {
                borrowFields.hidden = true;
                showBorrowMessage("You cannot request to borrow your own material.", "error");
                return;
            }

            const duplicateResult = await window.hiraSupabase
                .from("material_requests")
                .select("id")
                .eq("material_id", material.id)
                .eq("requester_id", user.id)
                .eq("status", "pending")
                .limit(1);

            if (duplicateResult.error) {
                throw duplicateResult.error;
            }

            if (Array.isArray(duplicateResult.data) && duplicateResult.data.length > 0) {
                showBorrowMessage("You already have a pending request for this material.", "error");
                return;
            }

            const insertResult = await window.hiraSupabase
                .from("material_requests")
                .insert({
                    material_id: material.id,
                    requester_id: user.id,
                    owner_id: material.user_id,
                    message: message,
                    status: "pending"
                });

            if (insertResult.error) {
                if (insertResult.error.code === "23505") {
                    showBorrowMessage("You already have a pending request for this material.", "error");
                    return;
                }
                throw insertResult.error;
            }

            closeBorrowPopup();
            showMaterialListStatus("Borrow request sent to " + material.title + ".", "success");
        } catch (error) {
            console.error("Unable to submit the borrow request:", error);
            showBorrowMessage("Unable to submit your request: " + actionErrorDetails(error, "submit this request"), "error");
        } finally {
            submittingBorrowRequest = false;
            borrowSubmitButton.disabled = false;
            borrowSubmitButton.textContent = "Submit Request";
        }
    }

    function initializeBorrowRequestUi() {
        if (!materialsGrid || !borrowPopup || !borrowForm) {
            return;
        }

        materialsGrid.addEventListener("click", function(event) {
            const target = event.target instanceof Element ? event.target : null;
            const trigger = target ? target.closest('[data-action="request-borrow"]') : null;
            if (!trigger) {
                return;
            }

            const card = trigger.closest(".material-card");
            if (card) {
                openBorrowPopup(card);
            }
        });

        borrowForm.addEventListener("submit", submitBorrowRequest);
        if (closeBorrowButton) {
            closeBorrowButton.addEventListener("click", closeBorrowPopup);
        }
        if (cancelBorrowButton) {
            cancelBorrowButton.addEventListener("click", closeBorrowPopup);
        }
        borrowPopup.addEventListener("click", function(event) {
            if (event.target === borrowPopup) {
                closeBorrowPopup();
            }
        });
        document.addEventListener("keydown", function(event) {
            if (event.key === "Escape" && borrowPopup.classList.contains("popup-open")) {
                closeBorrowPopup();
            }
        });
    }

    function showListMessage(container, message, includeLoginLink) {
        container.replaceChildren();
        const paragraph = document.createElement("p");
        paragraph.className = "borrow-request-list-message";
        paragraph.appendChild(document.createTextNode(message));

        if (includeLoginLink) {
            paragraph.appendChild(document.createTextNode(" "));
            const link = document.createElement("a");
            link.href = "login.html";
            link.textContent = "Sign in";
            paragraph.appendChild(link);
            paragraph.appendChild(document.createTextNode(" to view your requests."));
        }

        container.appendChild(paragraph);
    }

    function showListWarning(container, message) {
        if (!message) {
            return;
        }

        const warning = document.createElement("p");
        warning.className = "borrow-request-list-message borrow-request-list-warning";
        warning.textContent = message;
        container.prepend(warning);
    }

    function requestStatusLabel(status) {
        const normalized = typeof status === "string" ? status.toLowerCase() : "";
        if (normalized === "approved" || normalized === "rejected" || normalized === "pending") {
            return normalized;
        }
        return "unknown";
    }

    function formatRequestDate(value) {
        if (!value) {
            return "Date not available";
        }

        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "Date not available" : date.toLocaleString();
    }

    function appendRequestText(container, label, value) {
        const paragraph = document.createElement("p");
        paragraph.className = "borrow-request-detail";
        const labelElement = document.createElement("strong");
        labelElement.textContent = label + ": ";
        paragraph.append(labelElement, document.createTextNode(value));
        container.appendChild(paragraph);
    }

    function createDashboardRequestCard(request, view, userId) {
        const card = document.createElement("article");
        card.className = "borrow-request-card";

        const title = document.createElement("h4");
        title.textContent = materialTitleCache.get(request.material_id) || "Material unavailable";
        card.appendChild(title);

        if (view === "received" || view === "approved") {
            appendRequestText(
                card,
                "Requester",
                borrowerNameCache.get(request.requester_id) || "HiraHub student"
            );
        }

        appendRequestText(card, "Message", request.message || "No message provided.");
        appendRequestText(card, "Requested", formatRequestDate(request.created_at));
        if (view === "approved") {
            const approvalDate = request.approved_at;
            appendRequestText(
                card,
                "Approved",
                approvalDate ? formatRequestDate(approvalDate) : "Approval date not recorded"
            );
        }

        const footer = document.createElement("div");
        footer.className = "borrow-request-card-footer";
        const status = document.createElement("span");
        const normalizedStatus = requestStatusLabel(request.status);
        status.className = "borrow-request-status status-" + normalizedStatus;
        status.textContent = normalizedStatus.charAt(0).toUpperCase() + normalizedStatus.slice(1);
        footer.appendChild(status);

        if (
            view === "received"
            && normalizedStatus === "pending"
            && request.owner_id === userId
            && request.requester_id !== userId
        ) {
            const actions = document.createElement("div");
            actions.className = "borrow-request-actions";
            ["approved", "rejected"].forEach(function(nextStatus) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "button " + (nextStatus === "approved" ? "button-primary" : "button-outline");
                button.dataset.requestId = request.id;
                button.dataset.nextStatus = nextStatus;
                button.textContent = nextStatus === "approved" ? "Approve" : "Reject";
                actions.appendChild(button);
            });
            footer.appendChild(actions);
        }

        card.appendChild(footer);
        return card;
    }

    async function fetchMaterialTitles(requests) {
        const ids = Array.from(new Set(requests.map(function(request) {
            return request.material_id;
        }).filter(Boolean)));
        if (ids.length === 0) {
            return;
        }

        const result = await window.hiraSupabase
            .from("materials")
            .select("id, title")
            .in("id", ids);
        if (result.error) {
            throw result.error;
        }

        result.data.forEach(function(material) {
            materialTitleCache.set(material.id, material.title || "Untitled material");
        });
    }

    async function fetchBorrowerNames(requests) {
        const ids = Array.from(new Set(requests.map(function(request) {
            return request.requester_id;
        }).filter(Boolean)));
        if (ids.length === 0) {
            return;
        }

        const result = await window.hiraSupabase
            .from("profiles")
            .select("id, full_name")
            .in("id", ids);
        if (result.error) {
            console.error("Unable to load borrower names:", result.error);
            return "Borrower names could not be loaded: " + errorDetails(result.error);
        }

        result.data.forEach(function(profile) {
            if (profile.full_name) {
                borrowerNameCache.set(profile.id, profile.full_name);
            }
        });

        const missingName = ids.some(function(id) {
            return !borrowerNameCache.has(id);
        });
        return missingName
            ? "Some borrower names are unavailable. Check that the profiles SELECT policy permits these profiles."
            : "";
    }

    async function fetchRequests(column, userId, status) {
        let query = window.hiraSupabase
            .from("material_requests")
            .select("id, material_id, requester_id, owner_id, message, status, created_at, approved_at, updated_at")
            .eq(column, userId);
        if (status) {
            query = query.eq("status", status);
        }

        const result = await query.order("created_at", { ascending: false });
        if (result.error) {
            throw result.error;
        }
        return Array.isArray(result.data) ? result.data : [];
    }

    async function loadReceivedRequests(userId) {
        receivedRequests = [];
        try {
            const allRequests = await fetchRequests("owner_id", userId);
            const requests = allRequests.filter(function(request) {
                return requestStatusLabel(request.status) !== "approved";
            });
            receivedRequests = requests;
            await fetchMaterialTitles(requests);
            const nameWarning = await fetchBorrowerNames(requests);

            receivedRequestsList.replaceChildren();
            if (requests.length === 0) {
                showListMessage(receivedRequestsList, "You have not received any borrow requests yet.");
                return true;
            }

            showListWarning(receivedRequestsList, nameWarning);
            requests.forEach(function(request) {
                receivedRequestsList.appendChild(createDashboardRequestCard(request, "received", userId));
            });
            return true;
        } catch (error) {
            console.error("Unable to load received borrow requests:", error);
            showListMessage(receivedRequestsList, "Unable to load received requests: " + errorDetails(error));
            return false;
        }
    }

    async function loadApprovedBorrowers(userId) {
        approvedBorrowers = [];
        try {
            const requests = await fetchRequests("owner_id", userId, "approved");
            approvedBorrowers = requests;
            await fetchMaterialTitles(requests);
            const nameWarning = await fetchBorrowerNames(requests);

            approvedBorrowersList.replaceChildren();
            if (requests.length === 0) {
                showListMessage(approvedBorrowersList, "No approved borrowers yet.");
                return true;
            }

            showListWarning(approvedBorrowersList, nameWarning);
            requests.forEach(function(request) {
                approvedBorrowersList.appendChild(createDashboardRequestCard(request, "approved", userId));
            });
            return true;
        } catch (error) {
            console.error("Unable to load approved borrowers:", error);
            showListMessage(approvedBorrowersList, "Unable to load approved borrowers: " + errorDetails(error));
            return false;
        }
    }

    async function loadSubmittedRequests(userId) {
        try {
            const requests = await fetchRequests("requester_id", userId);
            const countElement = document.getElementById("myBorrowRequestCount");
            if (countElement) {
                countElement.textContent = requests.length + (requests.length === 1 ? " Request" : " Requests");
            }

            await fetchMaterialTitles(requests);

            submittedRequestsList.replaceChildren();
            if (requests.length === 0) {
                showListMessage(submittedRequestsList, "You have not requested to borrow any materials yet.");
                return true;
            }

            requests.forEach(function(request) {
                submittedRequestsList.appendChild(createDashboardRequestCard(request, "submitted", userId));
            });
            return true;
        } catch (error) {
            console.error("Unable to load your borrow request statuses:", error);
            showListMessage(submittedRequestsList, "Unable to load your requests: " + errorDetails(error));
            return false;
        }
    }

    function showDashboardFeedback(message, type) {
        if (!dashboardFeedback) {
            return;
        }

        dashboardFeedback.textContent = message;
        dashboardFeedback.className = "borrow-dashboard-feedback " + (type || "");
        dashboardFeedback.hidden = !message;
    }

    function updateRequestCardStatus(button, nextStatus) {
        const card = button.closest(".borrow-request-card");
        if (!card) {
            return;
        }

        const status = card.querySelector(".borrow-request-status");
        if (status) {
            status.className = "borrow-request-status status-" + nextStatus;
            status.textContent = nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1);
        }

        const actions = card.querySelector(".borrow-request-actions");
        if (actions) {
            actions.remove();
        }
    }

    async function loadDashboardRequests() {
        showListMessage(receivedRequestsList, "Loading requests...");
        showListMessage(submittedRequestsList, "Loading requests...");
        showListMessage(approvedBorrowersList, "Loading approved borrowers...");

        try {
            if (!window.hiraSupabase || !window.hiraSupabase.auth) {
                throw new Error("Supabase authentication is unavailable.");
            }

            const user = await getCurrentUser();
            if (!user) {
                showListMessage(receivedRequestsList, "Sign in to view requests.", true);
                showListMessage(submittedRequestsList, "Sign in to view requests.", true);
                showListMessage(approvedBorrowersList, "Sign in to view approved borrowers.", true);
                const countElement = document.getElementById("myBorrowRequestCount");
                if (countElement) {
                    countElement.textContent = "Sign in required";
                }
                return false;
            }

            const results = await Promise.all([
                loadReceivedRequests(user.id),
                loadSubmittedRequests(user.id),
                loadApprovedBorrowers(user.id)
            ]);
            return results.every(Boolean);
        } catch (error) {
            console.error("Unable to initialize dashboard borrow requests:", error);
            showListMessage(receivedRequestsList, "Unable to load requests: " + errorDetails(error));
            showListMessage(submittedRequestsList, "Unable to load requests: " + errorDetails(error));
            showListMessage(approvedBorrowersList, "Unable to load approved borrowers: " + errorDetails(error));
            return false;
        }
    }

    async function updateRequestStatus(button) {
        const requestId = button.dataset.requestId;
        const nextStatus = button.dataset.nextStatus;
        console.log("Starting borrow request status update:", {
            requestId: requestId,
            nextStatus: nextStatus
        });

        const request = receivedRequests.find(function(item) {
            return String(item.id) === String(requestId);
        });

        if (!request) {
            console.error("No request matches the clicked action:", {
                requestId: requestId,
                cachedRequestIds: receivedRequests.map(function(item) {
                    return String(item.id);
                })
            });
            showDashboardFeedback("Could not find this request. Refresh the dashboard and try again.", "error");
            return;
        }

        if ((nextStatus !== "approved" && nextStatus !== "rejected") || updatingRequest) {
            return;
        }

        if (request.status !== "pending") {
            showDashboardFeedback("This request is no longer pending. Refresh the dashboard and try again.", "error");
            return;
        }

        updatingRequest = true;
        const actionButtons = Array.prototype.slice.call(
            button.parentElement.querySelectorAll("button[data-request-id][data-next-status]")
        );
        actionButtons.forEach(function(actionButton) {
            actionButton.disabled = true;
        });
        showDashboardFeedback("", "");

        const diagnostics = {
            requestId: request.id,
            sessionUserId: null,
            requestOwnerId: request.owner_id,
            requesterId: request.requester_id,
            requestStatus: request.status,
            materialId: request.material_id,
            materialOwnerId: null
        };

        try {
            const user = await getCurrentUser();
            if (!user) {
                throw new Error("Sign in again before updating this request.");
            }
            diagnostics.sessionUserId = user.id;

            const latestRequestResult = await window.hiraSupabase
                .from("material_requests")
                .select("id, material_id, owner_id, requester_id, status")
                .eq("id", request.id)
                .maybeSingle();
            if (latestRequestResult.error) {
                throw latestRequestResult.error;
            }

            const latestRequest = latestRequestResult.data;
            if (!latestRequest) {
                throw new Error("The selected request could not be found or is not visible to your account.");
            }

            diagnostics.requestOwnerId = latestRequest.owner_id;
            diagnostics.requesterId = latestRequest.requester_id;
            diagnostics.requestStatus = latestRequest.status;
            diagnostics.materialId = latestRequest.material_id;

            const materialResult = await window.hiraSupabase
                .from("materials")
                .select("id, user_id")
                .eq("id", latestRequest.material_id)
                .maybeSingle();
            if (materialResult.error) {
                throw materialResult.error;
            }
            if (!materialResult.data) {
                throw new Error("The material owner could not be verified because the material is unavailable.");
            }

            diagnostics.materialOwnerId = materialResult.data.user_id;
            const isRequestOwner = user.id === latestRequest.owner_id;
            const isMaterialOwner = user.id === materialResult.data.user_id;
            console.debug("Borrow request ownership verification:", {
                requestId: diagnostics.requestId,
                sessionUserId: diagnostics.sessionUserId,
                requestOwnerId: diagnostics.requestOwnerId,
                requesterId: diagnostics.requesterId,
                status: diagnostics.requestStatus,
                materialId: diagnostics.materialId,
                materialOwnerId: diagnostics.materialOwnerId,
                isRequestOwner: isRequestOwner,
                isMaterialOwner: isMaterialOwner
            });

            if (!isRequestOwner) {
                throw new Error("Only the material owner can approve or reject this request.");
            }
            if (!isMaterialOwner || latestRequest.owner_id !== materialResult.data.user_id) {
                throw new Error("The request owner does not match the material owner. The request was not changed.");
            }
            if (latestRequest.requester_id === user.id) {
                throw new Error("You cannot approve or reject your own borrow request.");
            }
            if (latestRequest.status !== "pending") {
                throw new Error("This request is no longer pending. Refresh the dashboard and try again.");
            }

            const updatedAt = new Date().toISOString();
            const updatePayload = {
                status: nextStatus,
                updated_at: updatedAt
            };
            if (nextStatus === "approved") {
                updatePayload.approved_at = updatedAt;
            }

            const result = await window.hiraSupabase
                .from("material_requests")
                .update(updatePayload)
                .eq("id", latestRequest.id)
                .eq("owner_id", user.id)
                .select();

            console.debug("Borrow request update response:", {
                requestId: diagnostics.requestId,
                data: Array.isArray(result.data)
                    ? result.data.map(function(row) {
                        return {
                            id: row.id,
                            owner_id: row.owner_id,
                            requester_id: row.requester_id,
                            status: row.status,
                            approved_at: row.approved_at,
                            updated_at: row.updated_at
                        };
                    })
                    : result.data,
                error: result.error
            });

            if (result.error) {
                throw result.error;
            }

            if (
                !Array.isArray(result.data)
                || result.data.length === 0
                || result.data[0].id !== request.id
                || result.data[0].owner_id !== user.id
                || result.data[0].requester_id !== latestRequest.requester_id
                || result.data[0].status !== nextStatus
                || !result.data[0].updated_at
                || (nextStatus === "approved" && !result.data[0].approved_at)
            ) {
                throw new Error("No matching request was updated. Check that you own this request and that the material_requests UPDATE and SELECT policies allow it.");
            }

            request.status = nextStatus;
            request.updated_at = result.data[0].updated_at;
            if (nextStatus === "approved") {
                request.approved_at = result.data[0].approved_at;
            }
            updateRequestCardStatus(button, nextStatus);
            const refreshed = await loadDashboardRequests();
            const appearsInBorrowersList = nextStatus !== "approved"
                || approvedBorrowers.some(function(item) {
                    return item.id === request.id && item.status === "approved";
                });
            showDashboardFeedback(
                refreshed && appearsInBorrowersList
                    ? "Request " + nextStatus + "."
                    : nextStatus === "approved" && !appearsInBorrowersList
                        ? "Request approved in Supabase, but it is not visible in Approved Borrowers. Check the material_requests SELECT policy."
                        : "Request " + nextStatus + ", but the request lists could not be refreshed.",
                refreshed && appearsInBorrowersList ? "success" : "error"
            );
        } catch (error) {
            console.error("Unable to update the borrow request:", {
                ...diagnostics,
                nextStatus: nextStatus,
                error: error
            });
            showDashboardFeedback("Unable to update this request: " + actionErrorDetails(error, "update this request"), "error");
        } finally {
            updatingRequest = false;
            actionButtons.forEach(function(actionButton) {
                if (document.contains(actionButton)) {
                    actionButton.disabled = false;
                }
            });
        }
    }

    function initializeDashboardRequests() {
        if (!receivedRequestsList || !submittedRequestsList || !approvedBorrowersList) {
            return;
        }

        receivedRequestsList.addEventListener("click", function(event) {
            const target = event.target instanceof Element ? event.target : null;
            const button = target ? target.closest("button[data-request-id][data-next-status]") : null;
            console.log("Borrow request list click:", {
                targetTag: target ? target.tagName : null,
                requestId: button ? button.dataset.requestId : null,
                nextStatus: button ? button.dataset.nextStatus : null
            });
            if (button) {
                updateRequestStatus(button);
            }
        });

        loadDashboardRequests();
    }

    initializeBorrowRequestUi();
    initializeDashboardRequests();
})();
