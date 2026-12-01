(function() {
    const receivedList = document.getElementById("receivedServiceRequests");
    const submittedList = document.getElementById("submittedServiceRequests");
    const feedback = document.getElementById("serviceRequestDashboardFeedback");
    const requestCount = document.getElementById("myServiceRequestCount");

    if (!receivedList || !submittedList) {
        return;
    }

    const requestColumns = "id,service_id,requester_id,owner_id,message,status,created_at,updated_at,completed_at";
    let receivedRequests = [];
    let submittedRequests = [];
    let servicePosts = new Map();
    let profileNames = new Map();
    let updatingRequest = false;

    function errorDetails(error) {
        return error && error.message
            ? error.message + (error.code ? " (code " + error.code + ")" : "")
            : "An unexpected Supabase error occurred.";
    }

    function showFeedback(message, type) {
        if (!feedback) {
            return;
        }
        feedback.textContent = message;
        feedback.className = "service-request-dashboard-feedback " + (type || "");
        feedback.hidden = !message;
    }

    function showListMessage(list, message, signInPrompt) {
        list.replaceChildren();
        const paragraph = document.createElement("p");
        paragraph.className = "borrow-request-list-message";
        paragraph.textContent = message + (signInPrompt ? " " : "");
        if (signInPrompt) {
            const link = document.createElement("a");
            link.href = "login.html";
            link.textContent = "Sign In";
            paragraph.appendChild(link);
            paragraph.appendChild(document.createTextNode(" to view your requests."));
        }
        list.appendChild(paragraph);
    }

    function formatDate(value) {
        if (!value) {
            return "Date not available";
        }
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "Date not available" : date.toLocaleString();
    }

    function addDetail(card, label, value) {
        const paragraph = document.createElement("p");
        paragraph.className = "borrow-request-detail";
        const strong = document.createElement("strong");
        strong.textContent = label + ": ";
        paragraph.append(strong, document.createTextNode(value || "Not available"));
        card.appendChild(paragraph);
    }

    function createRequestCard(request, view, userId) {
        const card = document.createElement("article");
        card.className = "borrow-request-card";
        const post = servicePosts.get(String(request.service_id));
        const title = document.createElement("h4");
        title.textContent = post ? post.title : "Service post unavailable";
        card.appendChild(title);

        if (view === "received") {
            addDetail(card, "Requester", profileNames.get(request.requester_id) || "HiraHub student");
        } else {
            addDetail(card, "Service provider", post ? post.poster_name : "HiraHub student");
        }
        addDetail(card, "Message", request.message || "No message provided.");
        addDetail(card, "Requested", formatDate(request.created_at));
        if (request.completed_at) {
            addDetail(card, "Completed", formatDate(request.completed_at));
        }

        const footer = document.createElement("div");
        footer.className = "borrow-request-card-footer";
        const statusName = String(request.status || "unknown").toLowerCase();
        const status = document.createElement("span");
        status.className = "borrow-request-status status-" + statusName;
        status.textContent = statusName.charAt(0).toUpperCase() + statusName.slice(1);
        footer.appendChild(status);

        const canOwnerAct = view === "received" && request.owner_id === userId && request.requester_id !== userId;
        const canRequesterCancel = view === "submitted" && request.requester_id === userId;
        const nextStatuses = canOwnerAct
            ? statusName === "pending"
                ? ["approved", "rejected"]
                : statusName === "approved"
                    ? ["completed"]
                    : []
            : canRequesterCancel && statusName === "pending"
                ? ["cancelled"]
                : [];
        if (nextStatuses.length > 0) {
            const actions = document.createElement("div");
            actions.className = "borrow-request-actions";
            nextStatuses.forEach(function(nextStatus) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "button " + (nextStatus === "approved" || nextStatus === "completed" ? "button-primary" : "button-outline");
                button.dataset.requestId = request.id;
                button.dataset.nextStatus = nextStatus;
                button.textContent = nextStatus === "approved"
                    ? "Approve"
                    : nextStatus === "rejected"
                        ? "Reject"
                        : nextStatus === "cancelled"
                            ? "Cancel Request"
                            : "Mark Completed";
                actions.appendChild(button);
            });
            footer.appendChild(actions);
        }
        card.appendChild(footer);
        return card;
    }

    async function fetchRequestList(column, userId) {
        const result = await window.hiraSupabase
            .from("service_requests")
            .select(requestColumns)
            .eq(column, userId)
            .order("created_at", { ascending: false });
        if (result.error) {
            throw result.error;
        }
        return result.data || [];
    }

    async function loadDashboardRequests() {
        showListMessage(receivedList, "Loading requests...");
        showListMessage(submittedList, "Loading requests...");
        try {
            const sessionResult = await window.hiraSupabase.auth.getSession();
            if (sessionResult.error) {
                throw sessionResult.error;
            }
            const user = sessionResult.data && sessionResult.data.session
                ? sessionResult.data.session.user
                : null;
            if (!user) {
                receivedRequests = [];
                submittedRequests = [];
                showListMessage(receivedList, "Sign in to view requests.", true);
                showListMessage(submittedList, "Sign in to view requests.", true);
                if (requestCount) {
                    requestCount.textContent = "Sign in required";
                }
                return false;
            }

            const lists = await Promise.all([
                fetchRequestList("owner_id", user.id),
                fetchRequestList("requester_id", user.id)
            ]);
            receivedRequests = lists[0];
            submittedRequests = lists[1];
            if (requestCount) {
                requestCount.textContent = submittedRequests.length + (submittedRequests.length === 1 ? " Request" : " Requests");
            }

            const serviceIds = Array.from(new Set(receivedRequests.concat(submittedRequests).map(function(request) {
                return request.service_id;
            })));
            servicePosts = new Map();
            profileNames = new Map();
            if (serviceIds.length > 0) {
                const servicesResult = await window.hiraSupabase
                    .from("services")
                    .select("id, user_id, title, poster_name")
                    .in("id", serviceIds);
                if (servicesResult.error) {
                    throw servicesResult.error;
                }
                servicesResult.data.forEach(function(service) {
                    servicePosts.set(String(service.id), service);
                });

                const requesterIds = Array.from(new Set(receivedRequests.map(function(request) {
                    return request.requester_id;
                })));
                if (requesterIds.length > 0) {
                    const profilesResult = await window.hiraSupabase
                        .from("profiles")
                        .select("id, full_name")
                        .in("id", requesterIds);
                    if (profilesResult.error) {
                        console.error("Unable to load service requester names:", profilesResult.error);
                    } else {
                        profilesResult.data.forEach(function(profile) {
                            if (profile.full_name) {
                                profileNames.set(profile.id, profile.full_name);
                            }
                        });
                    }
                }
            }

            renderList(receivedList, receivedRequests, "received", user.id, "No requests for your services yet.");
            renderList(submittedList, submittedRequests, "submitted", user.id, "You have not sent any service requests yet.");
            return true;
        } catch (error) {
            console.error("Unable to load service requests:", error);
            if (requestCount) {
                requestCount.textContent = "Unavailable";
            }
            showListMessage(receivedList, "Unable to load incoming service requests: " + errorDetails(error));
            showListMessage(submittedList, "Unable to load your service requests: " + errorDetails(error));
            return false;
        }
    }

    function renderList(list, requests, view, userId, emptyMessage) {
        list.replaceChildren();
        if (requests.length === 0) {
            showListMessage(list, emptyMessage);
            return;
        }
        requests.forEach(function(request) {
            list.appendChild(createRequestCard(request, view, userId));
        });
    }

    async function updateRequest(button) {
        if (updatingRequest) {
            return;
        }
        const requestId = button.dataset.requestId;
        const nextStatus = button.dataset.nextStatus;
        if (!["approved", "rejected", "completed", "cancelled"].includes(nextStatus)) {
            return;
        }
        const isCancellation = nextStatus === "cancelled";
        const requests = isCancellation ? submittedRequests : receivedRequests;
        const request = requests.find(function(item) {
            return String(item.id) === String(requestId);
        });
        if (!request) {
            showFeedback("This request is not in the current list. Refresh and try again.", "error");
            return;
        }

        const expectedStatus = nextStatus === "completed" ? "approved" : "pending";
        if (request.status !== expectedStatus) {
            showFeedback("This request can no longer be updated from its current status.", "error");
            return;
        }

        updatingRequest = true;
        const actionButtons = Array.from(button.parentElement.querySelectorAll("button"));
        actionButtons.forEach(function(action) {
            action.disabled = true;
        });
        try {
            const sessionResult = await window.hiraSupabase.auth.getSession();
            if (sessionResult.error) {
                throw sessionResult.error;
            }
            const user = sessionResult.data && sessionResult.data.session
                ? sessionResult.data.session.user
                : null;
            if (!user) {
                throw new Error("Sign in again before updating this request.");
            }

            const actorColumn = isCancellation ? "requester_id" : "owner_id";
            const latestResult = await window.hiraSupabase
                .from("service_requests")
                .select("id, service_id, requester_id, owner_id, status")
                .eq("id", request.id)
                .maybeSingle();
            if (latestResult.error) {
                throw latestResult.error;
            }
            const latest = latestResult.data;
            if (!latest || latest[actorColumn] !== user.id || latest.status !== expectedStatus) {
                throw new Error("This request is no longer available for that action.");
            }

            if (!isCancellation) {
                const serviceResult = await window.hiraSupabase
                    .from("services")
                    .select("id, user_id")
                    .eq("id", latest.service_id)
                    .maybeSingle();
                if (serviceResult.error) {
                    throw serviceResult.error;
                }
                if (!serviceResult.data || serviceResult.data.user_id !== user.id || latest.owner_id !== user.id) {
                    throw new Error("Only the service post owner can update this request.");
                }
            }

            const update = { status: nextStatus, updated_at: new Date().toISOString() };
            if (nextStatus === "completed") {
                update.completed_at = new Date().toISOString();
            }
            const result = await window.hiraSupabase
                .from("service_requests")
                .update(update)
                .eq("id", latest.id)
                .eq(actorColumn, user.id)
                .eq("status", latest.status)
                .select(requestColumns);
            if (result.error) {
                throw result.error;
            }
            if (!result.data || result.data.length !== 1 || result.data[0].status !== nextStatus) {
                throw new Error("No service request was updated. Check the service_requests UPDATE and SELECT policies.");
            }

            const refreshed = await loadDashboardRequests();
            showFeedback(
                refreshed ? "Service request " + nextStatus + "." : "Request updated, but the lists could not be refreshed.",
                refreshed ? "success" : "error"
            );
        } catch (error) {
            console.error("Unable to update service request:", error);
            showFeedback("Unable to update service request: " + errorDetails(error), "error");
        } finally {
            updatingRequest = false;
            actionButtons.forEach(function(action) {
                if (document.contains(action)) {
                    action.disabled = false;
                }
            });
        }
    }

    [receivedList, submittedList].forEach(function(list) {
        list.addEventListener("click", function(event) {
            const target = event.target instanceof Element ? event.target : null;
            const button = target ? target.closest("button[data-request-id][data-next-status]") : null;
            if (button) {
                updateRequest(button);
            }
        });
    });

    if (!window.hiraSupabase || !window.hiraSupabase.auth) {
        showListMessage(receivedList, "Supabase authentication is unavailable.");
        showListMessage(submittedList, "Supabase authentication is unavailable.");
        return;
    }

    if (typeof window.hiraSupabase.auth.onAuthStateChange === "function") {
        window.hiraSupabase.auth.onAuthStateChange(function(event) {
            if (event !== "INITIAL_SESSION") {
                loadDashboardRequests();
            }
        });
    }
    loadDashboardRequests();
})();
