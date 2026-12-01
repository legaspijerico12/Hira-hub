// search bar & live filter for services
const searchForm = document.querySelector(".search-bar");
let browseSearchInput = null;
let materialSearchText = "";
window.hiraServiceSearchTerm = "";

if (searchForm) {
    browseSearchInput = searchForm.querySelector("input");

    browseSearchInput.addEventListener("input", function() {
        const query = browseSearchInput.value.toLowerCase().trim();
        window.hiraServiceSearchTerm = query;
        if (typeof window.hiraRenderServicePosts === "function") {
            window.hiraRenderServicePosts();
        }

        if (materialsGrid) {
            materialSearchText = query;
            renderAvailableMaterials();
        }
    });

    searchForm.addEventListener("submit", function(event) {
        event.preventDefault();

        const searchText = browseSearchInput.value.trim();
        if (document.getElementById("serviceColumns") || materialsGrid) {
            return;
        }

        if (searchText === "") {
            alert("Please enter something to search.");
        } else {
            alert("You searched for: " + searchText);
        }
    });
}

// smooth scroll for anchor links
const navigationLinks = document.querySelectorAll('a[href^="#"]');

navigationLinks.forEach(function(link) {
    link.addEventListener("click", function(event) {
        const targetId = link.getAttribute("href");

        if (targetId === "#" || targetId === "#share-popup" || targetId === "#request-popup") {
            return;
        }

        const target = document.querySelector(targetId);

        if (target) {
            event.preventDefault();

            target.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }
    });
});

// open & close popups on browse page
const postBtn = document.querySelector(".post-material-btn");
const requestBtn = document.querySelector(".request-material-btn");
const sharePopup = document.getElementById("share-popup");
const requestPopup = document.getElementById("request-popup");
const closeShareBtn = document.getElementById("closeShareBtn");
const closeRequestBtn = document.getElementById("closeRequestBtn");

if (postBtn && sharePopup) {
    postBtn.addEventListener("click", function(event) {
        event.preventDefault();
        if (shareMessage) {
            shareMessage.hidden = true;
            shareMessage.textContent = "";
        }
        sharePopup.classList.add("popup-open");
    });
}

if (requestBtn && requestPopup) {
    requestBtn.addEventListener("click", function(event) {
        event.preventDefault();
        requestPopup.classList.add("popup-open");
    });
}

if (closeShareBtn) {
    closeShareBtn.addEventListener("click", function() {
        sharePopup.classList.remove("popup-open");
    });
}

if (closeRequestBtn) {
    closeRequestBtn.addEventListener("click", function() {
        requestPopup.classList.remove("popup-open");
    });
}

// browse page category filter setup
const shareForm = document.getElementById("shareForm");
const requestForm = document.getElementById("requestForm");
const materialsGrid = document.getElementById("materialsGrid");
const requestsGrid = document.getElementById("requestsGrid");
const emptyMaterialsMsg = document.getElementById("emptyMaterialsMsg");
const emptyRequestsMsg = document.getElementById("emptyRequestsMsg");
const materialsStatus = document.getElementById("materialsStatus");
const shareMessage = document.getElementById("shareMessage");
const cancelShareBtn = document.getElementById("cancelShareBtn");
const materialImageInput = document.getElementById("materialImage");
const materialImagePreview = document.getElementById("materialImagePreview");
const materialImagePreviewImage = document.getElementById("materialImagePreviewImage");
const removeMaterialImageBtn = document.getElementById("removeMaterialImage");
const materialCategoryOptions = Array.from(
    document.querySelectorAll("#materialCategory option")
).map(function(option) {
    return option.value;
});
const materialImageBucket = "material-images";
const maxMaterialImageSize = 5 * 1024 * 1024;
const materialImageTypes = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp"
};
let selectedCategory = null;
let availableMaterials = [];
let browseUserId = null;
let deletingMaterial = false;
let materialsLoading = false;
let materialsLoadError = false;
let materialImagePreviewUrl = null;

function getMaterialImageExtension(file) {
    const extension = file.name.split(".").pop().toLowerCase();
    const expectedType = materialImageTypes[extension];

    if (!expectedType || (file.type && file.type.toLowerCase() !== expectedType)) {
        return "";
    }

    return extension === "jpeg" ? "jpg" : extension;
}

function validateMaterialImage(file) {
    if (file.size > maxMaterialImageSize) {
        return "Choose an image that is 5 MB or smaller.";
    }

    if (!getMaterialImageExtension(file)) {
        return "Unsupported image. Choose a JPG, JPEG, PNG, or WEBP file.";
    }

    return "";
}

function clearMaterialImagePreview() {
    if (materialImagePreviewUrl) {
        URL.revokeObjectURL(materialImagePreviewUrl);
        materialImagePreviewUrl = null;
    }

    if (materialImagePreviewImage) {
        materialImagePreviewImage.removeAttribute("src");
    }

    if (materialImagePreview) {
        materialImagePreview.hidden = true;
    }
}

function setMaterialImagePreview(file) {
    clearMaterialImagePreview();

    if (!file || !materialImagePreview || !materialImagePreviewImage) {
        return;
    }

    materialImagePreviewUrl = URL.createObjectURL(file);
    materialImagePreviewImage.src = materialImagePreviewUrl;
    materialImagePreview.hidden = false;
}

function getMaterialPostErrorMessage(error, step) {
    const message = error && typeof error.message === "string"
        ? error.message
        : "An unexpected Supabase error occurred.";
    const code = error && error.code ? " (code " + error.code + ")" : "";
    const hint = error && error.hint ? " " + error.hint : "";
    const operation = step === "image upload"
        ? "upload the image"
        : step === "database insert"
            ? "save the material"
            : "verify your sign-in";

    if (error && (error.code === "42501" || /row-level security|permission denied/i.test(message))) {
        let policy = "Check your authentication configuration.";
        if (step === "image upload") {
            policy = "Check the Storage bucket upload policy for your signed-in account.";
        } else if (step === "database insert") {
            policy = "Check the materials table INSERT grant and RLS policy for your signed-in account.";
        }
        return "Supabase denied permission to " + operation + ". " + policy
            + " Details: " + message + code + hint;
    }

    if (step === "image upload" && /bucket.*not found|not found.*bucket/i.test(message)) {
        return 'The "material-images" Storage bucket was not found. Create it in Supabase, then try again. Details: '
            + message + code + hint;
    }

    return "Could not " + operation + ". Supabase says: " + message + code + hint;
}

function showShareMessage(message, type) {
    if (!shareMessage) {
        return;
    }

    shareMessage.textContent = message;
    shareMessage.className = "form-message " + type;
    shareMessage.hidden = !message;
}

function showMaterialsStatus(message, type) {
    if (!materialsStatus) {
        return;
    }

    materialsStatus.textContent = message;
    materialsStatus.className = "material-status-message " + type;
    materialsStatus.hidden = !message;
}

if (cancelShareBtn && shareForm && sharePopup) {
    cancelShareBtn.addEventListener("click", function() {
        shareForm.reset();
        clearMaterialImagePreview();
        sharePopup.classList.remove("popup-open");
        showShareMessage("", "");
    });
}

if (materialImageInput) {
    materialImageInput.addEventListener("change", function() {
        const file = materialImageInput.files && materialImageInput.files[0];
        showShareMessage("", "");
        clearMaterialImagePreview();

        if (!file) {
            return;
        }

        const validationMessage = validateMaterialImage(file);
        if (validationMessage) {
            materialImageInput.value = "";
            showShareMessage(validationMessage, "error");
            return;
        }

        setMaterialImagePreview(file);
    });
}

if (removeMaterialImageBtn && materialImageInput) {
    removeMaterialImageBtn.addEventListener("click", function() {
        materialImageInput.value = "";
        clearMaterialImagePreview();
        showShareMessage("", "");
    });
}

// read category from url if coming from home page
const requestedCategory = new URLSearchParams(window.location.search).get("category");
if (requestedCategory) {
    selectedCategory = materialCategoryOptions.find(function(category) {
        return category.toLowerCase() === requestedCategory.trim().toLowerCase();
    }) || null;
}

if (selectedCategory) {
    document.getElementById("materialCategory").value = selectedCategory;
    document.getElementById("requestCategory").value = selectedCategory;
}

// show only posts in the selected category
function applyBrowseCategoryFilter() {
    if (requestsGrid) {
        const requestCards = Array.from(requestsGrid.querySelectorAll(".material-card"));
        let visibleRequests = 0;

        requestCards.forEach(function(card) {
            const matches = !selectedCategory
                || card.dataset.category === selectedCategory;
            card.style.display = matches ? "" : "none";
            if (matches) {
                visibleRequests += 1;
            }
        });

        if (emptyRequestsMsg) {
            if (selectedCategory && visibleRequests === 0) {
                emptyRequestsMsg.textContent = `No requests in ${selectedCategory} yet.`;
                emptyRequestsMsg.style.display = "";
            } else if (visibleRequests > 0) {
                emptyRequestsMsg.style.display = "none";
            } else {
                emptyRequestsMsg.textContent = "No requests yet. Click + Request above if you need a school item!";
                emptyRequestsMsg.style.display = "";
            }
        }
    }

    renderAvailableMaterials();

    const browseHeading = document.querySelector("#browse > .section-heading h2");
    if (browseHeading) {
        let resetLink = document.getElementById("clearCategoryFilter");
        if (selectedCategory && !resetLink) {
            resetLink = document.createElement("a");
            resetLink.id = "clearCategoryFilter";
            resetLink.href = "browse.html";
            resetLink.className = "show-all-btn";
            resetLink.textContent = "× Show All";
            resetLink.addEventListener("click", function(event) {
                event.preventDefault();
                setBrowseCategory(null);
            });
        }

        if (selectedCategory) {
            const headingText = document.createElement("span");
            headingText.textContent = `Browse Materials: ${selectedCategory}`;
            browseHeading.classList.add("filtered-heading");
            browseHeading.replaceChildren(headingText, resetLink);
        } else {
            browseHeading.classList.remove("filtered-heading");
            browseHeading.textContent = "Browse Materials";
        }
    }
}

function safeHttpUrl(value) {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) {
        return "";
    }

    try {
        const url = new URL(text);
        return url.protocol === "http:" || url.protocol === "https:"
            ? url.href
            : "";
    } catch (error) {
        return "";
    }
}

function createAvailableMaterialCard(material) {
    const card = document.createElement("article");
    card.className = "material-card";
    card.dataset.category = typeof material.category === "string" ? material.category : "";
    card.dataset.materialId = material.id || "";
    card.dataset.ownerId = material.user_id || "";

    const productImage = document.createElement("div");
    productImage.className = "product-image";
    const imageUrl = safeHttpUrl(material.image_url);
    if (imageUrl) {
        const image = document.createElement("img");
        image.src = imageUrl;
        image.alt = material.title || "Shared school material";
        image.loading = "lazy";
        image.addEventListener("error", function() {
            image.remove();
            productImage.textContent = "📦";
        });
        productImage.appendChild(image);
    } else {
        productImage.textContent = "📦";
    }

    const info = document.createElement("div");
    info.className = "material-info";

    const header = document.createElement("div");
    header.className = "material-info-header";

    const title = document.createElement("h3");
    title.textContent = typeof material.title === "string" ? material.title : "Untitled material";
    header.appendChild(title);

    const status = document.createElement("span");
    status.className = "availability material-availability";
    status.textContent = "✓ Available";
    header.appendChild(status);
    info.appendChild(header);

    const category = document.createElement("p");
    category.className = "material-category";
    category.textContent = "Category: " + (card.dataset.category || "Other");
    info.appendChild(category);

    const description = document.createElement("p");
    description.className = "material-description";
    description.textContent = typeof material.description === "string" && material.description.trim()
        ? material.description.trim()
        : "No description provided.";
    info.appendChild(description);

    const pickup = document.createElement("p");
    pickup.className = "material-pickup";
    pickup.textContent = typeof material.pickup_place === "string" && material.pickup_place.trim()
        ? "Pickup: " + material.pickup_place.trim()
        : "Pickup location not provided.";
    info.appendChild(pickup);

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const primaryActions = document.createElement("div");
    primaryActions.className = "material-primary-actions";

    const requestButton = document.createElement("button");
    requestButton.type = "button";
    requestButton.className = "borrow-btn borrow-request-trigger";
    requestButton.dataset.action = "request-borrow";
    requestButton.textContent = "Request to Borrow";
    primaryActions.appendChild(requestButton);

    const contactUrl = safeHttpUrl(material.contact_link);
    if (contactUrl) {
        const contact = document.createElement("a");
        contact.className = "borrow-btn material-contact-btn";
        contact.href = contactUrl;
        contact.target = "_blank";
        contact.rel = "noopener noreferrer";
        contact.textContent = "Contact owner";
        primaryActions.appendChild(contact);
    }
    actions.appendChild(primaryActions);

    if (browseUserId && browseUserId === material.user_id) {
        const deleteActions = document.createElement("div");
        deleteActions.className = "material-delete-actions";

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "borrow-btn material-delete-btn";
        deleteButton.dataset.action = "delete-material";
        deleteButton.dataset.materialId = material.id;
        deleteButton.textContent = "Delete";
        deleteActions.appendChild(deleteButton);
        actions.appendChild(deleteActions);
    }

    card.append(productImage, info, actions);
    return card;
}

function renderAvailableMaterials() {
    if (!materialsGrid) {
        return;
    }

    const matchingMaterials = availableMaterials.filter(function(material) {
        const matchesCategory = !selectedCategory || material.category === selectedCategory;
        const title = typeof material.title === "string" ? material.title.toLowerCase() : "";
        const matchesSearch = !materialSearchText || title.includes(materialSearchText);
        return matchesCategory && matchesSearch;
    });

    materialsGrid.replaceChildren();
    matchingMaterials.forEach(function(material) {
        materialsGrid.appendChild(createAvailableMaterialCard(material));
    });

    if (!emptyMaterialsMsg) {
        return;
    }

    if (matchingMaterials.length > 0) {
        emptyMaterialsMsg.style.display = "none";
        return;
    }

    if (materialsLoading && availableMaterials.length === 0) {
        emptyMaterialsMsg.textContent = "Loading available materials...";
    } else if (materialsLoadError && availableMaterials.length === 0) {
        emptyMaterialsMsg.textContent = "Unable to load materials right now. Please try again later.";
    } else if (availableMaterials.length === 0) {
        emptyMaterialsMsg.textContent = "No materials posted yet. Click + Post above to share a school item!";
    } else {
        const filters = [];
        if (selectedCategory) {
            filters.push("in " + selectedCategory);
        }
        if (materialSearchText) {
            filters.push('matching "' + materialSearchText + '"');
        }
        emptyMaterialsMsg.textContent = "No available materials " + filters.join(" ") + ".";
    }

    emptyMaterialsMsg.style.display = "";
}

async function loadAvailableMaterials() {
    materialsLoading = true;
    materialsLoadError = false;
    renderAvailableMaterials();

    try {
        if (!window.hiraSupabase) {
            throw new Error("Supabase client is unavailable.");
        }

        const result = await window.hiraSupabase
            .from("materials")
            .select("id, user_id, title, category, description, pickup_place, contact_link, image_url, status, created_at")
            .eq("status", "available")
            .order("created_at", { ascending: false });

        if (result.error) {
            throw result.error;
        }

        availableMaterials = Array.isArray(result.data) ? result.data : [];
        return true;
    } catch (error) {
        console.error("Unable to load available materials:", error);
        materialsLoadError = true;
        return false;
    } finally {
        materialsLoading = false;
        renderAvailableMaterials();
    }
}

async function deleteMaterialPost(button) {
    if (deletingMaterial) {
        return;
    }

    const materialId = button.dataset.materialId;
    const material = availableMaterials.find(function(item) {
        return String(item.id) === String(materialId);
    });
    if (!material || !window.hiraSupabase || !window.hiraSupabase.auth) {
        showMaterialsStatus("Unable to verify this material. Refresh the page and try again.", "error");
        return;
    }
    if (!window.confirm("Delete \"" + material.title + "\"? Material posts with request history cannot be deleted.")) {
        return;
    }

    deletingMaterial = true;
    button.disabled = true;
    showMaterialsStatus("", "");
    try {
        const sessionResult = await window.hiraSupabase.auth.getSession();
        if (sessionResult.error) {
            throw sessionResult.error;
        }
        const user = sessionResult.data && sessionResult.data.session
            ? sessionResult.data.session.user
            : null;
        if (!user || user.id !== material.user_id) {
            throw new Error("Only the material owner can delete this post.");
        }

        const latestMaterial = await window.hiraSupabase
            .from("materials")
            .select("id, user_id")
            .eq("id", materialId)
            .maybeSingle();
        if (latestMaterial.error) {
            throw latestMaterial.error;
        }
        if (!latestMaterial.data || latestMaterial.data.user_id !== user.id) {
            throw new Error("This material is no longer available or does not belong to your account.");
        }

        const requests = await window.hiraSupabase
            .from("material_requests")
            .select("id")
            .eq("material_id", materialId)
            .limit(1);
        if (requests.error) {
            throw requests.error;
        }
        if (requests.data && requests.data.length > 0) {
            throw new Error("This material has borrowing request history, so it cannot be deleted.");
        }

        const result = await window.hiraSupabase
            .from("materials")
            .delete()
            .eq("id", materialId)
            .eq("user_id", user.id)
            .select("id");
        if (result.error) {
            throw result.error;
        }
        if (!result.data || result.data.length === 0) {
            throw new Error("No material was deleted. Check the owner-only delete policy and try again.");
        }

        availableMaterials = availableMaterials.filter(function(item) {
            return String(item.id) !== String(materialId);
        });
        renderAvailableMaterials();
        showMaterialsStatus("Material post deleted.", "success");
    } catch (error) {
        console.error("Unable to delete the material post:", error);
        showMaterialsStatus(error.message || "Unable to delete this material post.", "error");
    } finally {
        deletingMaterial = false;
        if (document.contains(button)) {
            button.disabled = false;
        }
    }
}

if (materialsGrid) {
    materialsGrid.addEventListener("click", function(event) {
        const target = event.target instanceof Element ? event.target : null;
        const button = target ? target.closest('[data-action="delete-material"]') : null;
        if (button) {
            deleteMaterialPost(button);
        }
    });
}

// update url when switching categories
function setBrowseCategory(category) {
    selectedCategory = category;

    const url = new URL(window.location.href);
    if (category) {
        url.searchParams.set("category", category);
    } else {
        url.searchParams.delete("category");
    }
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);

    applyBrowseCategoryFilter();
}

document.querySelectorAll("#browse .category-grid .category-card[data-category]").forEach(function(card) {
    card.addEventListener("click", function(event) {
        event.preventDefault();
        setBrowseCategory(card.dataset.category);
        materialsGrid.scrollIntoView({ behavior: "smooth", block: "start" });
    });
});

// submit new material post
if (shareForm && materialsGrid) {
    shareForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const title = document.getElementById("materialTitle").value.trim();
        const category = document.getElementById("materialCategory").value;
        const description = document.getElementById("materialDescription").value.trim();
        const pickupPlace = document.getElementById("pickupPlace").value.trim();
        const contactInput = document.getElementById("contactLink").value.trim();
        const imageFile = materialImageInput && materialImageInput.files
            ? materialImageInput.files[0]
            : null;
        const contactLink = contactInput ? safeHttpUrl(contactInput) : "";
        const submitButton = shareForm.querySelector('button[type="submit"]');

        showShareMessage("", "");
        showMaterialsStatus("", "");

        if (!title || !category || !materialCategoryOptions.includes(category)) {
            showShareMessage("Enter a material title and select a category.", "error");
            return;
        }

        if (contactInput && !contactLink) {
            showShareMessage("Contact links must use http or https.", "error");
            return;
        }

        if (imageFile) {
            const imageValidationMessage = validateMaterialImage(imageFile);
            if (imageValidationMessage) {
                showShareMessage(imageValidationMessage, "error");
                return;
            }
        }

        if (!window.hiraSupabase || !window.hiraSupabase.auth) {
            showShareMessage("Sign-in is unavailable. Please try again later.", "error");
            return;
        }

        submitButton.disabled = true;
        let submissionStep = "session verification";
        let uploadedImagePath = null;

        try {
            const sessionResult = await window.hiraSupabase.auth.getSession();
            if (sessionResult.error) {
                throw sessionResult.error;
            }

            const session = sessionResult.data ? sessionResult.data.session : null;
            const user = session ? session.user : null;
            if (!user || !user.id) {
                showShareMessage("Please sign in before posting a material.", "error");
                return;
            }

            let imageUrl = null;
            if (imageFile) {
                submissionStep = "image upload";
                if (!window.hiraSupabase.storage) {
                    throw new Error("Supabase Storage is unavailable on the current client.");
                }

                const extension = getMaterialImageExtension(imageFile);
                const fileId = window.crypto && typeof window.crypto.randomUUID === "function"
                    ? window.crypto.randomUUID()
                    : Date.now() + "-" + Math.random().toString(36).slice(2);
                const imagePath = user.id + "/" + fileId + "." + extension;
                const uploadResult = await window.hiraSupabase.storage
                    .from(materialImageBucket)
                    .upload(imagePath, imageFile, {
                        cacheControl: "3600",
                        contentType: materialImageTypes[extension],
                        upsert: false
                    });

                if (uploadResult.error) {
                    throw uploadResult.error;
                }

                if (!uploadResult.data || !uploadResult.data.path) {
                    throw new Error("Supabase Storage completed without returning the uploaded image path.");
                }

                uploadedImagePath = uploadResult.data.path;
                imageUrl = window.hiraSupabase.storage
                    .from(materialImageBucket)
                    .getPublicUrl(uploadedImagePath)
                    .data.publicUrl;
            }

            submissionStep = "database insert";
            const result = await window.hiraSupabase.from("materials").insert({
                user_id: user.id,
                title: title,
                category: category,
                description: description || null,
                pickup_place: pickupPlace || null,
                contact_link: contactLink || null,
                image_url: imageUrl,
                status: "available"
            });

            if (result.error) {
                throw result.error;
            }

            shareForm.reset();
            clearMaterialImagePreview();
            sharePopup.classList.remove("popup-open");
            if (browseSearchInput) {
                browseSearchInput.value = "";
            }
            materialSearchText = "";
            setBrowseCategory(category);

            const refreshed = await loadAvailableMaterials();
            showMaterialsStatus(
                refreshed
                    ? "Material posted successfully."
                    : "Material posted, but the list could not be refreshed.",
                refreshed ? "success" : "error"
            );
        } catch (error) {
            console.error("Material submission failed during " + submissionStep + ":", error);

            if (uploadedImagePath && window.hiraSupabase.storage) {
                try {
                    const cleanupResult = await window.hiraSupabase.storage
                        .from(materialImageBucket)
                        .remove([uploadedImagePath]);
                    if (cleanupResult.error) {
                        console.error("Unable to remove the unlinked material image:", cleanupResult.error);
                    }
                } catch (cleanupError) {
                    console.error("Unable to remove the unlinked material image:", cleanupError);
                }
            }

            showShareMessage(getMaterialPostErrorMessage(error, submissionStep), "error");
        } finally {
            submitButton.disabled = false;
        }
    });
}

// submit new material request
if (requestForm && requestsGrid) {
    requestForm.addEventListener("submit", function(event) {
        event.preventDefault();

        const title = document.getElementById("requestTitle").value;
        const category = document.getElementById("requestCategory").value;
        const student = document.getElementById("requesterName").value;
        const pickup = document.getElementById("requestPickupPlace").value;
        const contact = document.getElementById("requestContactLink").value;
        const imageInput = document.getElementById("requestImage");

        let imageHTML = "🙋";
        if (imageInput.files.length > 0) {
            const imageURL = URL.createObjectURL(imageInput.files[0]);
            imageHTML = `<img src="${imageURL}" alt="${title}">`;
        }

        const newRequest = document.createElement("article");
        newRequest.className = "material-card";
        newRequest.dataset.category = category;
        newRequest.innerHTML = `
            <div class="product-image">${imageHTML}</div>
            <div class="material-info">
                <h3>${title}</h3>
                <p>Category: ${category}</p>
                <p>Requested by: ${student}</p>
                <p>Meetup: ${pickup}</p>
                <div class="card-actions">
                    <span class="availability">Looking for item</span>
                    <a href="${contact}" target="_blank" class="borrow-btn">Offer →</a>
                </div>
            </div>
        `;

        requestsGrid.prepend(newRequest);
        setBrowseCategory(category);

        requestForm.reset();
        document.getElementById("requestCategory").value = selectedCategory || materialCategoryOptions[0];
        requestPopup.classList.remove("popup-open");
    });
}

// apply category filter when browse page loads
if (materialsGrid) {
    if (window.hiraSupabase && window.hiraSupabase.auth) {
        window.hiraSupabase.auth.onAuthStateChange(function(_event, session) {
            browseUserId = session ? session.user.id : null;
            renderAvailableMaterials();
        });
        window.hiraSupabase.auth.getSession().then(function(result) {
            if (result.error) {
                console.error("Unable to check material ownership:", result.error);
                return;
            }
            browseUserId = result.data && result.data.session
                ? result.data.session.user.id
                : null;
            renderAvailableMaterials();
        }).catch(function(error) {
            console.error("Unable to check material ownership:", error);
        });
    }
    applyBrowseCategoryFilter();
    loadAvailableMaterials();
}
