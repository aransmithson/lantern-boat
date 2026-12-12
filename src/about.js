const storageKey = 'song-hoa-contact-draft-v1';
const form = document.querySelector('#contact-form');
const note = document.querySelector('#contact-note');
const status = document.querySelector('#contact-status');
const button = form.querySelector('button');
const { subject, message, email } = form.elements;
const formId = form.dataset.formId.trim();
const endpoint = /^[a-z0-9]+$/i.test(formId) ? `https://formspree.io/f/${formId}` : null;

function updateNote(text) {
  const delivery = endpoint
    ? 'Notes are sent privately through Formspree, not posted publicly.'
    : 'Email delivery isn’t set up yet.';
  note.textContent = `${delivery} ${text}`;
}

function restoreDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(storageKey));
    subject.value = typeof draft?.subject === 'string' ? draft.subject.slice(0, subject.maxLength) : '';
    message.value = typeof draft?.message === 'string' ? draft.message.slice(0, message.maxLength) : '';
    updateNote('Your draft stays in this browser until you send it.');
  } catch {
    updateNote('Drafts aren’t available in this browser.');
  }
}

function saveDraft() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ subject: subject.value, message: message.value }));
    updateNote('Your draft stays in this browser until you send it.');
  } catch {
    updateNote('This browser couldn’t save your draft.');
  }
}

restoreDraft();
button.disabled = !endpoint;
email.disabled = !endpoint;
form.hidden = false;

form.addEventListener('input', () => {
  subject.setCustomValidity('');
  message.setCustomValidity('');
  status.textContent = '';
  saveDraft();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  subject.setCustomValidity(subject.value.trim() ? '' : 'Enter a subject.');
  message.setCustomValidity(message.value.trim() ? '' : 'Write a note.');
  if (!form.reportValidity()) return;

  const payload = new FormData(form);
  payload.set('subject', subject.value.trim());
  payload.set('message', message.value.trim());
  if (!email.value) payload.delete('email');
  saveDraft();
  subject.readOnly = message.readOnly = email.readOnly = button.disabled = true;
  status.textContent = 'Sending your note…';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: payload,
    });
    if (response.ok) {
      form.reset();
      saveDraft();
      status.textContent = 'Thanks. Your note was sent.';
    } else if (response.status === 429) {
      status.textContent = 'Too many notes were sent recently. Try again in a minute.';
    } else {
      status.textContent = 'Your note couldn’t be sent. Please try again.';
    }
  } catch {
    status.textContent = 'Couldn’t reach the contact service. Check your connection and try again.';
  } finally {
    subject.readOnly = message.readOnly = email.readOnly = button.disabled = false;
  }
});
