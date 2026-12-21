package com.labmentix.mentorplatform.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TestController {

    @GetMapping("/api/mentor/test")
    public String mentorTest() {
        return "Welcome Mentor! Authentication successful.";
    }

    @GetMapping("/api/student/test")
    public String studentTest() {
        return "Welcome Student! Authentication successful.";
    }
}