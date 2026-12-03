(() => {
  "use strict";

  const config = {
    endpoint: "",
    maxFiles: 3,
    maxFileSizeMb: 10,
    allowedFileTypes: [],
    ...(window.AGARI_SUPPORT_CONFIG || {}),
  };

  const form = document.querySelector("#support-form");
  if (!form) return;

  const submitButton = document.querySelector("#submit-button");
  const successPanel = document.querySelector("#success-panel");
  const successMessage = document.querySelector("#success-message");
  const ticketReferenceWrap = document.querySelector("#ticket-reference-wrap");
  const ticketReference = document.querySelector("#ticket-reference");
  const newRequestButton = document.querySelector("#new-request-button");
  const previewDialog = document.querySelector("#preview-dialog");
  const previewSummary = document.querySelector("#preview-summary");
  const previewClose = document.querySelector("#preview-close");
  const previewReturnButton = document.querySelector("#preview-return-button");
  const downloadRequestButton = document.querySelector("#download-request-button");
  const attachmentInput = document.querySelector("#attachments");
  const fileList = document.querySelector("#file-list");
  const fileError = document.querySelector("#file-error");
  const summaryInput = document.querySelector("#summary");
  const descriptionInput = document.querySelector("#description");

  let selectedFiles = [];
  let preparedPayload = null;

  const isPreviewMode = () => !config.endpoint;

  function updateCharacterCount(input, counterId, max) {
    const counter = document.querySelector(`#${counterId}`);
    if (!counter) return;
    const count = input.value.length;
    counter.textContent = `${count} / ${max}`;
    counter.style.color = count > max * 0.9 ? "#8c5c04" : "";
  }

  summaryInput?.addEventListener("input", () =>
    updateCharacterCount(summaryInput, "summary-count", 120),
  );
  descriptionInput?.addEventListener("input", () =>
    updateCharacterCount(descriptionInput, "description-count", 3000),
  );

  function getErrorElement(field) {
    if (field.name === "urgency") {
      return document.querySelector('[data-error-for="urgency"]');
    }
    return document.querySelector(`[data-error-for="${field.id || field.name}"]`);
  }

  function clearErrors() {
    form.querySelectorAll(".field-error").forEach((element) => {
      element.textContent = "";
    });
    form.querySelectorAll("[aria-invalid='true']").forEach((element) => {
      element.removeAttribute("aria-invalid");
    });
  }

  function showFieldError(field, message) {
    const errorElement = getErrorElement(field);
    if (errorElement) {
      if (!errorElement.id) {
        errorElement.id = `error-${field.name || field.id}`;
      }
      errorElement.textContent = message;
      errorElement.setAttribute("role", "alert");

      const describedBy = new Set(
        (field.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean),
      );
      describedBy.add(errorElement.id);
      field.setAttribute("aria-describedby", [...describedBy].join(" "));
    }
    field.setAttribute("aria-invalid", "true");
  }

  function validateForm() {
    clearErrors();
    let firstInvalid = null;

    form.querySelectorAll("input, select, textarea").forEach((field) => {
      if (field.type === "file") return;

      if (field.type === "radio") {
        const group = form.querySelectorAll(`input[name="${field.name}"]`);
        const checked = Array.from(group).some((item) => item.checked);
        if (!checked && field.required) {
          if (!firstInvalid) firstInvalid = field;
          showFieldError(field, "Choose an urgency level.");
        }
        return;
      }

      if (!field.validity.valid) {
        if (!firstInvalid) firstInvalid = field;
        if (field.validity.valueMissing) {
          showFieldError(field, "This field is required.");
        } else if (field.validity.typeMismatch) {
          showFieldError(field, "Enter a valid email address.");
        } else if (field.validity.tooShort) {
          showFieldError(field, `Please add at least ${field.minLength} characters.`);
        } else {
          showFieldError(field, "Check this field and try again.");
        }
      } else if (
        field.minLength > 0 &&
        field.value.trim().length > 0 &&
        field.value.trim().length < field.minLength
      ) {
        if (!firstInvalid) firstInvalid = field;
        showFieldError(field, `Please add at least ${field.minLength} characters.`);
      }
    });

    validateFiles();

    if (fileError.textContent) {
      if (!firstInvalid) firstInvalid = attachmentInput;
    }

    if (firstInvalid) {
      firstInvalid.focus({ preventScroll: true });
      firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }

    return true;
  }

  function validateFiles() {
    setFileError("");
    const maxBytes = config.maxFileSizeMb * 1024 * 1024;

    if (selectedFiles.length > config.maxFiles) {
      setFileError(`Choose no more than ${config.maxFiles} files.`);
      return false;
    }

    const invalidSize = selectedFiles.find((file) => file.size > maxBytes);
    if (invalidSize) {
      setFileError(`${invalidSize.name} is larger than ${config.maxFileSizeMb} MB.`);
      return false;
    }

    const allowedExtensions = [
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
      ".txt",
      ".log",
      ".csv",
      ".json",
    ];
    if (config.allowedFileTypes.length) {
      const invalidType = selectedFiles.find((file) => {
        const extension = `.${file.name.split(".").pop()?.toLowerCase() || ""}`;
        return (
          !config.allowedFileTypes.includes(file.type) &&
          !allowedExtensions.includes(extension)
        );
      });
      if (invalidType) {
        setFileError(`${invalidType.name} is not an accepted file type.`);
        return false;
      }
    }

    return true;
  }

  function setFileError(message) {
    fileError.textContent = message;
    if (message) {
      attachmentInput.setAttribute("aria-invalid", "true");
    } else {
      attachmentInput.removeAttribute("aria-invalid");
    }
  }

  function renderFiles() {
    fileList.innerHTML = "";
    selectedFiles.forEach((file, index) => {
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = `${file.name} · ${formatBytes(file.size)}`;
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "Remove";
      removeButton.setAttribute("aria-label", `Remove ${file.name}`);
      removeButton.addEventListener("click", () => {
        selectedFiles.splice(index, 1);
        renderFiles();
        validateFiles();
      });
      item.append(label, removeButton);
      fileList.append(item);
    });
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  attachmentInput?.addEventListener("change", () => {
    selectedFiles = [...selectedFiles, ...Array.from(attachmentInput.files || [])];
    attachmentInput.value = "";
    renderFiles();
    validateFiles();
  });

  const uploadZone = document.querySelector(".upload-zone");
  ["dragenter", "dragover"].forEach((eventName) => {
    uploadZone?.addEventListener(eventName, (event) => {
      event.preventDefault();
      uploadZone.classList.add("is-dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    uploadZone?.addEventListener(eventName, (event) => {
      event.preventDefault();
      uploadZone.classList.remove("is-dragging");
    });
  });
  uploadZone?.addEventListener("drop", (event) => {
    selectedFiles = [...selectedFiles, ...Array.from(event.dataTransfer?.files || [])];
    renderFiles();
    validateFiles();
  });

  function createPayload() {
    const formData = new FormData(form);
    formData.delete("attachments");
    selectedFiles.forEach((file) => formData.append("attachments", file));

    const payload = {};
    formData.forEach((value, key) => {
      if (key !== "attachments") payload[key] = value;
    });
    payload.attachments = selectedFiles.map((file) => ({
      name: file.name,
      size: file.size,
      type: file.type,
    }));
    payload.submitted_at = new Date().toISOString();
    payload.form_version = "agari-support-1.0";
    payload.channel = "web";
    payload.source = "agari-support-form";

    formData.append("submitted_at", payload.submitted_at);
    formData.append("form_version", payload.form_version);
    formData.append("channel", payload.channel);
    formData.append("source", payload.source);

    return { formData, payload };
  }

  function labelFor(fieldName, value) {
    if (!value) return "Not provided";
    const labels = {
      "account-access": "Account access or sign-in",
      permissions: "Permissions or user role",
      submission: "Data submission or upload",
      "metadata-validation": "Metadata or validation",
      "search-download": "Search, download or data visibility",
      "delivered-functionality": "Delivered functionality or platform issue",
      "security-privacy": "Security or privacy concern",
      low: "Low",
      medium: "Medium",
      high: "High",
    };
    return labels[value] || String(value).replaceAll("-", " ");
  }

  function openPreview(payload) {
    preparedPayload = payload;
    previewSummary.innerHTML = "";

    const fields = [
      ["Requester", payload.full_name],
      ["Work email", payload.email],
      ["Organisation", payload.organisation],
      ["Country", payload.country],
      ["Support area", labelFor("category", payload.category)],
      ["Urgency", labelFor("urgency", payload.urgency)],
      ["Summary", payload.summary],
      ["Affected users", payload.affected_users || "Not provided"],
      ["Attachments", payload.attachments.length ? payload.attachments.map((f) => f.name).join(", ") : "None"],
    ];

    fields.forEach(([label, value]) => {
      const wrapper = document.createElement("div");
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = label;
      detail.textContent = value;
      wrapper.append(term, detail);
      previewSummary.append(wrapper);
    });

    previewDialog.showModal();
    document.body.style.overflow = "hidden";
  }

  function closePreview() {
    previewDialog.close();
    document.body.style.overflow = "";
  }

  previewClose?.addEventListener("click", closePreview);
  previewReturnButton?.addEventListener("click", closePreview);
  previewDialog?.addEventListener("close", () => {
    document.body.style.overflow = "";
  });
  previewDialog?.addEventListener("click", (event) => {
    if (event.target === previewDialog) closePreview();
  });

  downloadRequestButton?.addEventListener("click", () => {
    if (!preparedPayload) return;
    const blob = new Blob([JSON.stringify(preparedPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `agari-support-request-${date}.json`;
    link.click();
    URL.revokeObjectURL(url);
  });

  function showSuccess(payload, requestId) {
    form.hidden = true;
    successPanel.hidden = false;

    if (requestId) {
      ticketReference.textContent = requestId;
      ticketReferenceWrap.hidden = false;
      successMessage.textContent =
        "Keep the support reference above for follow-up. The ASLM helpdesk will contact you using the details you provided.";
    } else {
      ticketReferenceWrap.hidden = true;
      successMessage.textContent =
        "The ASLM helpdesk will contact you using the details you provided.";
    }

    successPanel.focus();
  }

  async function submitToEndpoint(formData) {
    const response = await fetch(config.endpoint, {
      method: "POST",
      body: formData,
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      let message = "";
      try {
        message = (await response.json()).error || "";
      } catch {
        // not JSON - keep the generic message
      }
      const error = new Error(`The support endpoint returned ${response.status}.`);
      error.userMessage = message;
      throw error;
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) return {};
    try {
      return await response.json();
    } catch {
      return {};
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validateForm()) return;

    const { formData, payload } = createPayload();

    if (isPreviewMode()) {
      openPreview(payload);
      return;
    }

    const originalLabel = submitButton.querySelector("span")?.textContent;
    submitButton.disabled = true;
    submitButton.querySelector("span").textContent = "Submitting request…";

    try {
      const result = await submitToEndpoint(formData);
      showSuccess(payload, result.request_id || "");
    } catch (error) {
      console.error(error);
      form.querySelector(".submit-error")?.remove();
      const errorElement = document.createElement("p");
      errorElement.className = "submit-error";
      errorElement.setAttribute("role", "alert");
      errorElement.textContent = error.userMessage
        ? `We could not submit your request: ${error.userMessage}`
        : "We could not submit your request. Check your connection and try again, or contact ASLM support through the published helpdesk route.";
      form.querySelector(".form-actions").prepend(errorElement);
    } finally {
      submitButton.disabled = false;
      submitButton.querySelector("span").textContent = originalLabel;
    }
  });

  newRequestButton?.addEventListener("click", () => {
    form.reset();
    selectedFiles = [];
    preparedPayload = null;
    renderFiles();
    clearErrors();
    updateCharacterCount(summaryInput, "summary-count", 120);
    updateCharacterCount(descriptionInput, "description-count", 3000);
    successPanel.hidden = true;
    form.hidden = false;
    form.querySelector("input, select, textarea")?.focus({ preventScroll: true });
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  form.querySelector(".form-actions")?.addEventListener("click", (event) => {
    if (event.target.closest(".submit-error")) {
      event.target.closest(".submit-error").remove();
    }
  });

  updateCharacterCount(summaryInput, "summary-count", 120);
  updateCharacterCount(descriptionInput, "description-count", 3000);
})();
