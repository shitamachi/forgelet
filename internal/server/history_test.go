package server

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/shitamachi/forgelet/internal/run"
	"github.com/shitamachi/forgelet/internal/storage"
)

func TestHistoryAPI(t *testing.T) {
	h := newHarness(t, 2)
	h.manual(testWorkflow)
	for _, p := range []string{"/api/runs", "/api/deployments"} {
		code, body := h.admin(http.MethodGet, p, nil)
		if code != 200 || body[0] != '[' {
			t.Fatalf("legacy list: %d %s", code, body)
		}
		code, body = h.admin(http.MethodGet, p+"?page=1&size=10&days=7", nil)
		var page storage.HistoryPage[run.Run]
		if code != 200 || json.Unmarshal(body, &page) != nil || page.Items == nil || page.Size != 10 || page.Until.IsZero() || (p == "/api/runs" && (page.Total != 1 || len(page.Items[0].Jobs[0].Plan.Steps) != 0)) {
			t.Fatalf("history response %d: %s", code, body)
		}
		for _, q := range []string{"page=0", "page=bad", "page=3&size=0", "page=1&size=101", "page=1&days=-1", "page=1&until=invalid"} {
			if code, _ := h.admin(http.MethodGet, p+"?"+q, nil); code != 400 {
				t.Errorf("%s?%s: %d", p, q, code)
			}
		}
	}
}
