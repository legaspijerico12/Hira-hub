(function() {
    const offeringFeed = document.getElementById("offeringServiceFeed");
    const helpFeed = document.getElementById("helpServiceFeed");

    if (!offeringFeed || !helpFeed) {
        return;
    }

    const supabase = window.hiraSupabase;
    const openPostButton = document.getElementById("openPostModal");
    const postModal = document.getElementById("postModal");
    const closePostButton = document.getElementById("closePostModal");
    const postForm = document.getElementById("servicePostForm");
    const postType = document.getElementById("postType");
    const availabilityField = document.getElementById("availabilityField");
    const priorityField = document.getElementById("priorityField");
    const availabilitySelect = document.getElementById("serviceAvailability");
    const prioritySelect = document.getElementById("servicePriority");
    const formMessage = document.getElementById("serviceFormMessage");
    const pageMessage = document.getElementById("servicePageMessage");
    const detailsModal = document.getElementById("serviceDetailsModal");
    const closeDetailsButton = document.getElementById("closeServiceDetailsModal");
    const requestModal = document.getElementById("serviceRequestModal");
    const closeRequestButton = document.getElementById("closeServiceRequestModal");
    const requestTitle = document.getElementById("serviceRequestTitle");
    const requestPostTitle = document.getElementById("serviceRequestPostTitle");
    const requestOwner = document.getElementById("serviceRequestOwner");
    const requestLoginPrompt = document.getElementById("serviceRequestLoginPrompt");
    const requestForm = document.getElementById("serviceRequestForm");
    const requestMessage = document.getElementById("serviceRequestMessage");
    const requestFormMessage = document.getElementById("serviceRequestFormMessage");
    const submitRequestButton = document.getElementById("submitServiceRequestButton");
    const detailsTitle = document.getElementById("serviceDetailsTitle");
    const detailsType = document.getElementById("serviceDetailsType");
    const detailsIndicator = document.getElementById("serviceDetailsIndicator");
    const detailsDescription = document.getElementById("serviceDetailsDescription");
    const detailsPoster = document.getElementById("serviceDetailsPoster");
    const detailsMeetup = document.getElementById("serviceDetailsMeetup");
    const detailsMessage = document.getElementById("serviceDetailsMessage");
    const detailsContact = document.getElementById("serviceDetailsContact");
    const serviceColumns = document.getElementById("serviceColumns");

    const serviceColumnsToSelect = "id,user_id,post_type,title,details,poster_name,meetup_spot,contact_link,availability,priority,created_at";
    const serviceRequestColumnsToSelect = "id,service_id,requester_id,owner_id,message,status,created_at,updated_at,completed_at";
    let servicePosts = [];
    let currentUser = null;
    let selectedPost = null;
    let activeServiceRequestPost = null;
    let submittingServiceRequest = false;
    let deletingServicePost = false;

    function setMessage(element, message, kind) {
        element.textContent = message;
        element.hidden = !message;
        element.classList.toggle("is-error", kind === "error");
        element.classList.toggle("is-success", kind === "success");
    }

    function showAuthPrompt(container, message) {
        container.replaceChildren();
        const text = document.createElement("p");
        text.textContent = message + " ";
        const signIn = document.createElement("a");
        signIn.href = "login.html";
        signIn.textContent = "Sign In";
        const separator = document.createTextNode(" or ");
        const register = document.createElement("a");
        register.href = "register.html";
        register.textContent = "Sign Up";
        text.append(signIn, separator, register, document.createTextNode("."));
        container.appendChild(text);
    }

    function showFeedError(message) {
        [offeringFeed, helpFeed].forEach(function(feed) {
            feed.replaceChildren();
            const error = document.createElement("p");
            error.className = "service-empty-state is-error";
            error.textContent = message;
            feed.appendChild(error);
        });
    }

    function getIndicator(post) {
        if (post.post_type === "offer") {
            return post.availability || "Availability not specified";
        }
        return post.priority || "Priority not specified";
    }

    function renderServiceCard(post) {
        const isOffer = post.post_type === "offer";
        const card = document.createElement("article");
        card.className = "service-post";

        const header = document.createElement("div");
        header.className = "service-post-header";
        const titleGroup = document.createElement("div");
        titleGroup.className = "post-title-group";
        const badge = document.createElement("span");
        badge.className = "post-type-badge " + (isOffer ? "badge-offer" : "badge-request");
        badge.textContent = isOffer ? "Offering a Service" : "Looking for Help";
        const title = document.createElement("h3");
        title.textContent = post.title;
        titleGroup.append(badge, title);
        const indicator = document.createElement("span");
        indicator.className = "service-indicator " + (isOffer ? "service-indicator-availability" : "service-indicator-priority");
        indicator.textContent = getIndicator(post);
        header.append(titleGroup, indicator);

        const description = document.createElement("p");
        description.className = "service-card-description";
        description.textContent = post.details;

        const footer = document.createElement("div");
        footer.className = "service-post-footer";
        const metadata = document.createElement("span");
        metadata.className = "post-meta";
        metadata.append(document.createTextNode("Posted by "));
        const poster = document.createElement("strong");
        poster.textContent = post.poster_name;
        metadata.appendChild(poster);
        const meetup = document.createElement("span");
        meetup.textContent = post.meetup_spot;
        metadata.append(document.createTextNode(" · " + (meetup.textContent || "Meetup spot not specified")));

        const cardActions = document.createElement("div");
        cardActions.className = "service-card-actions";
        const detailsButton = document.createElement("button");
        detailsButton.type = "button";
        detailsButton.className = "button button-outline service-details-button";
        detailsButton.textContent = "View Details";
        detailsButton.addEventListener("click", function() {
            openServiceDetails(post);
        });

        cardActions.appendChild(detailsButton);
        if (!currentUser || currentUser.id !== post.user_id) {
            const requestButton = document.createElement("button");
            requestButton.type = "button";
            requestButton.className = "button button-primary service-request-action";
            requestButton.textContent = isOffer ? "Request Service" : "Offer Help";
            requestButton.addEventListener("click", function() {
                openServiceRequestModal(post);
            });
            cardActions.appendChild(requestButton);
        }

        if (currentUser && currentUser.id === post.user_id) {
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "button button-outline service-delete-button";
            deleteButton.dataset.serviceId = post.id;
            deleteButton.textContent = "Delete";
            deleteButton.addEventListener("click", function() {
                deleteServicePost(post, deleteButton);
            });
            cardActions.appendChild(deleteButton);
        }

        footer.append(metadata, cardActions);
        card.append(header, description, footer);
        return card;
    }

    function renderPosts() {
        const searchTerm = String(window.hiraServiceSearchTerm || "").toLowerCase().trim();
        const matchingPosts = servicePosts.filter(function(post) {
            const searchableText = [
                post.title,
                post.details,
                post.poster_name,
                post.meetup_spot,
                post.availability,
                post.priority
            ].filter(Boolean).join(" ").toLowerCase();
            return searchableText.includes(searchTerm);
        });

        [
            { feed: offeringFeed, type: "offer", emptyText: "No services are being offered right now." },
            { feed: helpFeed, type: "request", emptyText: "No one is looking for help right now." }
        ].forEach(function(section) {
            const posts = matchingPosts.filter(function(post) {
                return post.post_type === section.type;
            });
            section.feed.replaceChildren();
            if (posts.length === 0) {
                const emptyState = document.createElement("p");
                emptyState.className = "service-empty-state";
                emptyState.textContent = searchTerm ? "No posts match your search." : section.emptyText;
                section.feed.appendChild(emptyState);
                return;
            }
            posts.forEach(function(post) {
                section.feed.appendChild(renderServiceCard(post));
            });
        });
    }

    function getSafeContactUrl(value) {
        const contact = String(value || "").trim();
        if (!contact) {
            return null;
        }

        const candidate = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)
            ? "mailto:" + contact
            : contact;
        try {
            const url = new URL(candidate);
            if (url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:") {
                return url.href;
            }
        } catch (_error) {
            return null;
        }
        return null;
    }

    function openServiceDetails(post) {
        selectedPost = post;
        const isOffer = post.post_type === "offer";
        detailsTitle.textContent = post.title;
        detailsType.className = "post-type-badge " + (isOffer ? "badge-offer" : "badge-request");
        detailsType.textContent = isOffer ? "Offering a Service" : "Looking for Help";
        detailsIndicator.className = "service-indicator " + (isOffer ? "service-indicator-availability" : "service-indicator-priority");
        detailsIndicator.textContent = getIndicator(post);
        detailsDescription.textContent = post.details;
        detailsPoster.textContent = "Posted by " + (post.poster_name || "Student");
        detailsMeetup.textContent = "Meetup spot: " + (post.meetup_spot || "Not specified");
        detailsMessage.replaceChildren();
        detailsContact.replaceChildren();

        if (!currentUser) {
            showAuthPrompt(detailsMessage, "Sign in to contact this student.");
        } else if (currentUser.id === post.user_id) {
            detailsMessage.textContent = "You cannot contact yourself through your own post.";
        } else {
            const contactUrl = getSafeContactUrl(post.contact_link);
            if (!post.contact_link) {
                detailsMessage.textContent = "The student has not provided a contact link.";
            } else if (!contactUrl) {
                detailsMessage.textContent = "This contact link is invalid. Please ask the student to update it.";
            } else {
                detailsMessage.textContent = "Contact " + (post.poster_name || "the student") + ":";
                const link = document.createElement("a");
                link.className = "button " + (isOffer ? "button-outline" : "button-primary") + " service-contact-link";
                link.href = contactUrl;
                link.textContent = isOffer ? "Request Service" : "Offer Help";
                if (!contactUrl.startsWith("mailto:")) {
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                }
                detailsContact.appendChild(link);
            }
        }

        detailsModal.classList.add("show");
        detailsModal.setAttribute("aria-hidden", "false");
    }

    async function openServiceRequestModal(post) {
        activeServiceRequestPost = post;
        requestForm.reset();
        requestForm.hidden = true;
        requestLoginPrompt.hidden = true;
        setMessage(requestFormMessage, "", "");
        requestTitle.textContent = post.post_type === "offer" ? "Request Service" : "Offer Help";
        requestPostTitle.textContent = post.title;
        requestOwner.textContent = "Post owner: " + (post.poster_name || "HiraHub student");
        requestModal.classList.add("show");
        requestModal.setAttribute("aria-hidden", "false");
        requestLoginPrompt.textContent = "Checking your sign-in...";
        requestLoginPrompt.hidden = false;

        try {
            const user = await getAuthenticatedUser();
            if (!user) {
                showAuthPrompt(requestLoginPrompt, "Sign in or register to submit this request.");
                return;
            }
            if (user.id === post.user_id) {
                requestLoginPrompt.textContent = "You cannot send a request to your own post.";
                return;
            }

            requestLoginPrompt.hidden = true;
            requestForm.hidden = false;
            requestMessage.focus();
        } catch (error) {
            console.error("Unable to check sign-in status for the service request:", error);
            requestLoginPrompt.textContent = "Unable to check your sign-in status. Please refresh and try again.";
        }
    }

    async function submitServiceRequest(event) {
        event.preventDefault();
        if (!activeServiceRequestPost || submittingServiceRequest) {
            return;
        }
        const message = requestMessage.value.trim();
        if (!message) {
            setMessage(requestFormMessage, "Enter a message before submitting.", "error");
            requestMessage.focus();
            return;
        }
        if (!supabase || typeof supabase.from !== "function") {
            setMessage(requestFormMessage, "Supabase is unavailable. Please try again later.", "error");
            return;
        }

        submittingServiceRequest = true;
        submitRequestButton.disabled = true;
        submitRequestButton.textContent = "Submitting...";
        setMessage(requestFormMessage, "", "");
        try {
            const user = await getAuthenticatedUser();
            if (!user) {
                requestForm.hidden = true;
                requestLoginPrompt.hidden = false;
                showAuthPrompt(requestLoginPrompt, "Sign in or register to submit this request.");
                return;
            }
            if (user.id === activeServiceRequestPost.user_id) {
                throw new Error("You cannot request help from your own post.");
            }

            const postResult = await supabase
                .from("services")
                .select("id, user_id")
                .eq("id", activeServiceRequestPost.id)
                .maybeSingle();
            if (postResult.error) {
                throw postResult.error;
            }
            if (!postResult.data || postResult.data.user_id !== activeServiceRequestPost.user_id) {
                throw new Error("This service post is no longer available.");
            }

            const duplicateResult = await supabase
                .from("service_requests")
                .select("id")
                .eq("service_id", activeServiceRequestPost.id)
                .eq("requester_id", user.id)
                .eq("status", "pending")
                .limit(1);
            if (duplicateResult.error) {
                throw duplicateResult.error;
            }
            if (duplicateResult.data && duplicateResult.data.length > 0) {
                setMessage(requestFormMessage, "You already have a pending request for this post.", "error");
                return;
            }

            const result = await supabase
                .from("service_requests")
                .insert({
                    service_id: activeServiceRequestPost.id,
                    requester_id: user.id,
                    owner_id: postResult.data.user_id,
                    message: message,
                    status: "pending"
                })
                .select(serviceRequestColumnsToSelect)
                .single();
            if (result.error) {
                throw result.error;
            }
            if (!result.data) {
                throw new Error("Supabase did not return the saved service request.");
            }

            closeModal(requestModal);
            pageMessage.textContent = "Your request was sent to " + (activeServiceRequestPost.poster_name || "the post owner") + ".";
            pageMessage.classList.remove("is-error");
            pageMessage.hidden = false;
        } catch (error) {
            console.error("Unable to submit the service request:", error);
            setMessage(
                requestFormMessage,
                error.code === "23505"
                    ? "You already have a pending request for this post."
                    : error.message || "Unable to submit this request.",
                "error"
            );
        } finally {
            submittingServiceRequest = false;
            submitRequestButton.disabled = false;
            submitRequestButton.textContent = "Submit Request";
        }
    }

    async function deleteServicePost(post, button) {
        if (deletingServicePost) {
            return;
        }
        if (!window.confirm("Delete \"" + post.title + "\"? Posts with service request history cannot be deleted.")) {
            return;
        }

        deletingServicePost = true;
        button.disabled = true;
        pageMessage.hidden = true;
        try {
            const user = await getAuthenticatedUser();
            if (!user || user.id !== post.user_id) {
                throw new Error("Only the post owner can delete this service.");
            }

            const latestPost = await supabase
                .from("services")
                .select("id, user_id")
                .eq("id", post.id)
                .maybeSingle();
            if (latestPost.error) {
                throw latestPost.error;
            }
            if (!latestPost.data || latestPost.data.user_id !== user.id) {
                throw new Error("This service post is no longer available or does not belong to your account.");
            }

            const requests = await supabase
                .from("service_requests")
                .select("id")
                .eq("service_id", post.id)
                .limit(1);
            if (requests.error) {
                throw requests.error;
            }
            if (requests.data && requests.data.length > 0) {
                throw new Error("This service has request history, so it cannot be deleted.");
            }

            const result = await supabase
                .from("services")
                .delete()
                .eq("id", post.id)
                .eq("user_id", user.id)
                .select("id");
            if (result.error) {
                throw result.error;
            }
            if (!result.data || result.data.length === 0) {
                throw new Error("No service post was deleted. Check the owner-only delete policy and try again.");
            }

            servicePosts = servicePosts.filter(function(item) {
                return String(item.id) !== String(post.id);
            });
            renderPosts();
            pageMessage.textContent = "Service post deleted.";
            pageMessage.classList.remove("is-error");
            pageMessage.hidden = false;
        } catch (error) {
            console.error("Unable to delete the service post:", error);
            pageMessage.textContent = error.message || "Unable to delete this service post.";
            pageMessage.classList.add("is-error");
            pageMessage.hidden = false;
        } finally {
            deletingServicePost = false;
            if (document.contains(button)) {
                button.disabled = false;
            }
        }
    }

    function closeModal(modal) {
        modal.classList.remove("show");
        modal.setAttribute("aria-hidden", "true");
    }

    function updatePostTypeFields() {
        const offering = postType.value === "offer";
        availabilityField.hidden = !offering;
        availabilitySelect.disabled = !offering;
        availabilitySelect.required = offering;
        priorityField.hidden = offering;
        prioritySelect.disabled = offering;
        prioritySelect.required = !offering;
    }

    async function getAuthenticatedUser() {
        const result = await supabase.auth.getSession();
        if (result.error) {
            throw result.error;
        }
        currentUser = result.data.session ? result.data.session.user : null;
        return currentUser;
    }

    function openPostModal() {
        setMessage(formMessage, "", "");
        postModal.classList.add("show");
        postModal.setAttribute("aria-hidden", "false");
    }

    openPostButton.addEventListener("click", async function() {
        pageMessage.hidden = true;
        pageMessage.classList.remove("is-error");
        if (!supabase || !supabase.auth) {
            openPostModal();
            setMessage(formMessage, "Sign-in services are unavailable. Please try again later.", "error");
            return;
        }
        openPostButton.disabled = true;
        try {
            const user = await getAuthenticatedUser();
            if (user) {
                openPostModal();
            } else {
                openPostModal();
                showAuthPrompt(formMessage, "Sign in or create an account to publish a service post.");
                formMessage.hidden = false;
            }
        } catch (error) {
            console.error("Unable to check sign-in status before opening the service form:", error);
            openPostModal();
            setMessage(formMessage, "Unable to check your sign-in status. Please refresh and try again.", "error");
        } finally {
            openPostButton.disabled = false;
        }
    });

    closePostButton.addEventListener("click", function() {
        closeModal(postModal);
    });
    closeDetailsButton.addEventListener("click", function() {
        closeModal(detailsModal);
    });
    closeRequestButton.addEventListener("click", function() {
        closeModal(requestModal);
    });
    [postModal, detailsModal, requestModal].forEach(function(modal) {
        modal.addEventListener("click", function(event) {
            if (event.target === modal) {
                closeModal(modal);
            }
        });
    });
    document.addEventListener("keydown", function(event) {
        if (event.key === "Escape") {
            closeModal(postModal);
            closeModal(detailsModal);
            closeModal(requestModal);
        }
    });
    postType.addEventListener("change", updatePostTypeFields);
    updatePostTypeFields();
    requestForm.addEventListener("submit", submitServiceRequest);

    postForm.addEventListener("submit", async function(event) {
        event.preventDefault();
        setMessage(formMessage, "", "");
        if (!postForm.reportValidity()) {
            return;
        }
        if (!supabase || !supabase.auth || typeof supabase.from !== "function") {
            setMessage(formMessage, "Supabase is unavailable. Please try again later.", "error");
            return;
        }

        const submitButton = postForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        submitButton.textContent = "Publishing...";
        try {
            const user = await getAuthenticatedUser();
            if (!user) {
                showAuthPrompt(formMessage, "Sign in or create an account before publishing.");
                formMessage.hidden = false;
                return;
            }

            const type = postType.value;
            const contactInput = document.getElementById("postContact").value.trim();
            const contactUrl = contactInput ? getSafeContactUrl(contactInput) : null;
            if (contactInput && !contactUrl) {
                setMessage(formMessage, "Enter a valid http, https, or email contact link.", "error");
                return;
            }

            const post = {
                user_id: user.id,
                post_type: type,
                title: document.getElementById("postTitle").value.trim(),
                details: document.getElementById("postDetails").value.trim(),
                poster_name: document.getElementById("postName").value.trim(),
                meetup_spot: document.getElementById("postMeetup").value.trim(),
                contact_link: contactUrl,
                availability: type === "offer" ? availabilitySelect.value : null,
                priority: type === "request" ? prioritySelect.value : null
            };

            const result = await supabase
                .from("services")
                .insert(post)
                .select(serviceColumnsToSelect)
                .single();
            if (result.error) {
                throw result.error;
            }
            if (!result.data) {
                throw new Error("Supabase did not return the saved service post.");
            }

            servicePosts.unshift(result.data);
            renderPosts();
            pageMessage.textContent = "Your service post has been published.";
            pageMessage.hidden = false;
            postForm.reset();
            postType.value = "offer";
            updatePostTypeFields();
            closeModal(postModal);
        } catch (error) {
            console.error("Unable to publish the service post:", error);
            setMessage(formMessage, error.message || "Unable to publish your post. Please try again.", "error");
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Publish Post";
        }
    });

    if (serviceColumns) {
        window.hiraRenderServicePosts = renderPosts;
    }

    async function loadServicePosts() {
        if (!supabase || typeof supabase.from !== "function") {
            console.error("Supabase is unavailable; service posts could not be loaded.");
            showFeedError("Services are unavailable right now. Please try again later.");
            return;
        }

        try {
            const result = await supabase
                .from("services")
                .select(serviceColumnsToSelect)
                .order("created_at", { ascending: false });
            if (result.error) {
                console.error("Unable to load service posts from Supabase:", result.error);
                const message = result.error.code === "PGRST205"
                    ? "The Services database table is not set up yet. Please ask the site administrator to run supabase-services-setup.sql."
                    : "Could not load service posts. Please refresh the page and try again.";
                showFeedError(message);
                return;
            }
            servicePosts = result.data || [];
            renderPosts();
        } catch (error) {
            console.error("Unable to load service posts from Supabase:", error);
            showFeedError("Could not load service posts. Please refresh the page and try again.");
        }
    }

    if (supabase && supabase.auth && typeof supabase.auth.onAuthStateChange === "function") {
        supabase.auth.onAuthStateChange(function(_event, session) {
            currentUser = session ? session.user : null;
            renderPosts();
            if (selectedPost && detailsModal.classList.contains("show")) {
                openServiceDetails(selectedPost);
            }
        });
    }

    if (supabase && supabase.auth && typeof supabase.auth.getSession === "function") {
        getAuthenticatedUser()
            .catch(function(error) {
                console.error("Unable to restore the student session on Services:", error);
            })
            .finally(loadServicePosts);
    } else {
        loadServicePosts();
    }
})();
