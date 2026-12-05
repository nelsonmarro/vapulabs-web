package handlers

import (
	"errors"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type fakeEmailSender struct {
	err   error
	calls int
	email string
}

func (f *fakeEmailSender) SendContactForm(name, email, message string) error {
	f.calls++
	f.email = email
	return f.err
}

func TestContactHandler_HandleSubmit(t *testing.T) {
	const (
		success     = "Mensaje recibido"
		sendFailure = "No pudimos enviar tu mensaje"
	)

	tests := []struct {
		name       string
		body       string
		sendErr    error
		wantStatus int
		wantBody   string
		wantCalls  int
	}{
		{"sends the message", `{"nombre":"Ana","email":"ana@example.com","mensaje":"Hola"}`, nil, 200, success, 1},
		{"trims the email", `{"nombre":"Ana","email":" ana@example.com ","mensaje":"Hola"}`, nil, 200, success, 1},
		{"reports a failed send", `{"nombre":"Ana","email":"ana@example.com","mensaje":"Hola"}`, errors.New("secreto interno"), 200, sendFailure, 1},
		{"rejects blank fields", `{"nombre":"  ","email":"ana@example.com","mensaje":""}`, nil, 200, "Completa tu nombre", 0},
		{"rejects an invalid email", `{"nombre":"Ana","email":"ana","mensaje":"Hola"}`, nil, 200, "correo no parece válido", 0},
		{"rejects an email with a display name", `{"nombre":"Ana","email":"Ana <ana@example.com>","mensaje":"Hola"}`, nil, 200, "correo no parece válido", 0},
		{"rejects an oversized message", `{"nombre":"Ana","email":"ana@example.com","mensaje":"` + strings.Repeat("a", 5001) + `"}`, nil, 200, "demasiado largo", 0},
		{"rejects bad JSON", `{invalid`, nil, 400, "", 0},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sender := &fakeEmailSender{err: tt.sendErr}
			h := NewContactHandler(sender, log.New(io.Discard, "", 0))
			req := httptest.NewRequest(http.MethodPost, "/contact", strings.NewReader(tt.body))
			req.Header.Set("Content-Type", "application/json")
			rr := httptest.NewRecorder()

			h.HandleSubmit(rr, req)

			body := rr.Body.String()
			if rr.Code != tt.wantStatus {
				t.Errorf("status = %d, want %d", rr.Code, tt.wantStatus)
			}
			if !strings.Contains(body, tt.wantBody) {
				t.Errorf("body does not contain %q: %s", tt.wantBody, body)
			}
			if tt.wantBody != success && strings.Contains(body, success) {
				t.Error("shows success although the message was not sent")
			}
			if strings.Contains(body, "secreto interno") {
				t.Error("leaks the internal error to the visitor")
			}
			if sender.calls != tt.wantCalls {
				t.Errorf("sender calls = %d, want %d", sender.calls, tt.wantCalls)
			}
			if tt.wantCalls == 1 && sender.email != "ana@example.com" {
				t.Errorf("email = %q", sender.email)
			}
		})
	}
}
